import pickle
import numpy as np
import io
import os

from fastapi import FastAPI, File, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from PIL import Image

# ── App initialisation ────────────────────────────────────────────────────────
app = FastAPI(
    title="CIFAR-10 Image Classifier",
    description="CNN-based image classifier for 10 CIFAR-10 categories.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Constants ─────────────────────────────────────────────────────────────────
CLASS_NAMES = [
    "airplane", "automobile", "bird", "cat", "deer",
    "dog", "frog", "horse", "ship", "truck",
]
MODEL_PATH = os.path.join(os.path.dirname(__file__), "cifar10_cnn_model.pkl")
IMG_SIZE = (32, 32)

# ── Model loading ─────────────────────────────────────────────────────────────
def load_model():
    """Load the pre-trained CIFAR-10 model from the pickle file."""
    if not os.path.exists(MODEL_PATH):
        raise FileNotFoundError(
            f"Model file not found at '{MODEL_PATH}'. "
            "Please place 'cifar10_cnn_model.pkl' in the same directory as app.py."
        )
    with open(MODEL_PATH, "rb") as f:
        model = pickle.load(f)
    return model

try:
    model = load_model()
    print("[OK] Model loaded successfully from cifar10_cnn_model.pkl")
except FileNotFoundError as exc:
    model = None
    print(f"[WARNING] {exc}")

# ── Static files & root route ─────────────────────────────────────────────────
STATIC_DIR = os.path.join(os.path.dirname(__file__), "static")
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")


@app.get("/", include_in_schema=False)
async def serve_index():
    """Serve the main frontend page."""
    return FileResponse(os.path.join(STATIC_DIR, "index.html"))


# ── Health check ──────────────────────────────────────────────────────────────
@app.get("/health")
async def health():
    return {"status": "ok", "model_loaded": model is not None}


# ── Prediction endpoint ───────────────────────────────────────────────────────
@app.post("/predict")
async def predict(file: UploadFile = File(...)):
    """
    Accept an image file, preprocess it, run inference, and return:
      - predicted_class  : string label
      - confidence       : float (percentage, 2 dp)
      - all_probabilities: dict of {class: probability_percentage}
    """
    # ── Guard: model must be loaded ───────────────────────────────────────────
    if model is None:
        raise HTTPException(
            status_code=503,
            detail=(
                "Model is not loaded. "
                "Ensure 'cifar10_cnn_model.pkl' exists next to app.py and restart the server."
            ),
        )

    # ── Guard: file must be an image ──────────────────────────────────────────
    if not file.content_type.startswith("image/"):
        raise HTTPException(
            status_code=400,
            detail=f"Uploaded file must be an image. Got: {file.content_type}",
        )

    try:
        # ── Read & preprocess ─────────────────────────────────────────────────
        raw_bytes = await file.read()
        image = Image.open(io.BytesIO(raw_bytes)).convert("RGB")
        image = image.resize(IMG_SIZE, Image.LANCZOS)
        img_array = np.array(image, dtype=np.float32) / 255.0          # normalise [0, 1]
        img_array = np.expand_dims(img_array, axis=0)                   # (1, 32, 32, 3)

        # ── Inference ─────────────────────────────────────────────────────────
        predictions = model.predict(img_array)                          # shape: (1, 10)
        probabilities = predictions[0].tolist()                         # list of 10 floats

        # ── Build response ────────────────────────────────────────────────────
        predicted_index = int(np.argmax(probabilities))
        predicted_class = CLASS_NAMES[predicted_index]
        confidence = round(float(probabilities[predicted_index]) * 100, 2)

        all_probabilities = {
            cls: round(float(prob) * 100, 2)
            for cls, prob in zip(CLASS_NAMES, probabilities)
        }

        return {
            "predicted_class": predicted_class,
            "confidence": confidence,
            "all_probabilities": all_probabilities,
        }

    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Prediction failed: {str(exc)}")
