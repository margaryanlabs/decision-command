from __future__ import annotations

import os
from threading import Lock

from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

APP_VERSION = "veto-fingpt-gateway-v1"
BASE_MODEL_ID = os.getenv("FINGPT_BASE_MODEL_ID", "meta-llama/Llama-2-7b-hf").strip()
ADAPTER_MODEL_ID = os.getenv("FINGPT_ADAPTER_MODEL_ID", "FinGPT/fingpt-mt_llama2-7b_lora").strip()
HF_TOKEN = (os.getenv("HF_TOKEN") or "").strip() or None
GATEWAY_TOKEN = (os.getenv("FINGPT_GATEWAY_TOKEN") or "").strip()

app = FastAPI(title="VETO FinGPT inference", version=APP_VERSION)
_model = None
_tokenizer = None
_model_lock = Lock()


class Document(BaseModel):
    text: str = Field(min_length=1, max_length=600)
    source_reference: str = Field(min_length=1, max_length=2000)
    observed_at: str = Field(min_length=1, max_length=80)


class InferenceRequest(BaseModel):
    model_id: str = Field(min_length=1, max_length=200)
    task: str
    asset: str = Field(min_length=1, max_length=20)
    documents: list[Document] = Field(min_length=1, max_length=8)


def _authorize(authorization: str | None) -> None:
    if not GATEWAY_TOKEN:
        return
    expected = f"Bearer {GATEWAY_TOKEN}"
    if authorization != expected:
        raise HTTPException(status_code=401, detail="unauthorized")


def _load_model():
    global _model, _tokenizer
    if _model is not None and _tokenizer is not None:
        return _model, _tokenizer

    with _model_lock:
        if _model is not None and _tokenizer is not None:
            return _model, _tokenizer

        import torch
        from peft import PeftModel
        from transformers import AutoModelForCausalLM, AutoTokenizer

        if not torch.cuda.is_available():
            raise RuntimeError("FinGPT gateway requires a CUDA GPU")

        auth_kwargs = {"use_auth_token": HF_TOKEN} if HF_TOKEN else {}
        tokenizer = AutoTokenizer.from_pretrained(BASE_MODEL_ID, **auth_kwargs)
        if tokenizer.pad_token_id is None:
            tokenizer.pad_token = tokenizer.eos_token
        base = AutoModelForCausalLM.from_pretrained(
            BASE_MODEL_ID,
            torch_dtype=torch.float16,
            device_map="auto",
            low_cpu_mem_usage=True,
            **auth_kwargs,
        )
        model = PeftModel.from_pretrained(
            base,
            ADAPTER_MODEL_ID,
            **auth_kwargs,
        )
        model.eval()
        _model = model
        _tokenizer = tokenizer
        return model, tokenizer


def _sentiment_from_text(text: str) -> str:
    normalized = text.strip().lower()
    for label in ("negative", "neutral", "positive"):
        if normalized.startswith(label) or f" {label}" in normalized:
            return label
    raise RuntimeError("FinGPT returned an unrecognized sentiment label")


def _infer_one(text: str) -> tuple[str, float]:
    import torch

    model, tokenizer = _load_model()
    prompt = (
        "Instruction: What is the sentiment of this news? "
        "Please choose an answer from {negative/neutral/positive}.\n"
        f"Input: {text}\n"
        "Answer:"
    )
    tokens = tokenizer(prompt, return_tensors="pt", truncation=True, max_length=512)
    input_ids = tokens["input_ids"].to(model.device)
    attention_mask = tokens["attention_mask"].to(model.device)

    with torch.inference_mode():
        generated = model.generate(
            input_ids=input_ids,
            attention_mask=attention_mask,
            max_new_tokens=5,
            do_sample=False,
            return_dict_in_generate=True,
            output_scores=True,
            pad_token_id=tokenizer.eos_token_id,
        )
    new_ids = generated.sequences[0][input_ids.shape[-1] :]
    decoded = tokenizer.decode(new_ids, skip_special_tokens=True)
    sentiment = _sentiment_from_text(decoded)

    confidence = 0.0
    if generated.scores and len(new_ids):
        first_step = torch.softmax(generated.scores[0][0].float(), dim=-1)
        confidence = float(first_step[int(new_ids[0])].item())
    return sentiment, max(0.0, min(1.0, confidence))


@app.get("/health")
def health() -> dict[str, object]:
    import torch

    return {
        "status": "ok" if torch.cuda.is_available() else "degraded",
        "version": APP_VERSION,
        "cuda": bool(torch.cuda.is_available()),
        "base_model": BASE_MODEL_ID,
        "adapter_model": ADAPTER_MODEL_ID,
        "model_loaded": _model is not None,
    }


@app.post("/infer")
def infer(
    request: InferenceRequest,
    authorization: str | None = Header(default=None),
) -> dict[str, object]:
    _authorize(authorization)
    if request.task != "financial_sentiment":
        raise HTTPException(status_code=422, detail="unsupported task")
    if request.model_id != ADAPTER_MODEL_ID:
        raise HTTPException(status_code=422, detail="model_id does not match deployed FinGPT adapter")

    try:
        predictions = [
            {
                "sentiment": sentiment,
                "confidence": confidence,
            }
            for sentiment, confidence in (_infer_one(document.text) for document in request.documents)
        ]
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    return {
        "model_version": ADAPTER_MODEL_ID,
        "base_model": BASE_MODEL_ID,
        "task": request.task,
        "asset": request.asset.upper(),
        "predictions": predictions,
        "grants_decision_authority": False,
        "grants_risk_authority": False,
        "grants_execution_authority": False,
    }
