from __future__ import annotations
import math, os
from threading import Lock, Thread
from fastapi import FastAPI, Header, HTTPException
from huggingface_hub import hf_hub_download
from pydantic import BaseModel, Field

APP_VERSION="veto-fingpt-cpu-gguf-v1"
BASE_REPO=os.getenv("FINGPT_BASE_GGUF_REPO","TheBloke/Llama-2-7B-GGUF").strip()
BASE_FILE=os.getenv("FINGPT_BASE_GGUF_FILE","llama-2-7b.Q3_K_M.gguf").strip()
LORA_REPO=os.getenv("FINGPT_LORA_GGUF_REPO","shohaibsmallick/fingpt-mt_llama2-7b_lora-F16-GGUF").strip()
LORA_FILE=os.getenv("FINGPT_LORA_GGUF_FILE","fingpt-mt_llama2-7b_lora-f16.gguf").strip()
MODEL_ID=os.getenv("FINGPT_ADAPTER_MODEL_ID","FinGPT/fingpt-mt_llama2-7b_lora").strip()
HF_TOKEN=(os.getenv("HF_TOKEN") or "").strip() or None
GATEWAY_TOKEN=(os.getenv("FINGPT_GATEWAY_TOKEN") or "").strip()
N_CTX=int(os.getenv("FINGPT_N_CTX","768"))
N_THREADS=int(os.getenv("FINGPT_N_THREADS",str(max(2,os.cpu_count() or 2))))
CACHE_DIR=os.getenv("FINGPT_MODEL_CACHE","/tmp/fingpt-models").strip()

app=FastAPI(title="VETO FinGPT CPU inference",version=APP_VERSION)
_model=None
_model_lock=Lock()
_model_error=None
_loading=False

class Document(BaseModel):
    text:str=Field(min_length=1,max_length=600)
    source_reference:str=Field(min_length=1,max_length=2000)
    observed_at:str=Field(min_length=1,max_length=80)

class InferenceRequest(BaseModel):
    model_id:str=Field(min_length=1,max_length=200)
    task:str
    asset:str=Field(min_length=1,max_length=20)
    documents:list[Document]=Field(min_length=1,max_length=8)

def _authorize(authorization):
    if GATEWAY_TOKEN and authorization != f"Bearer {GATEWAY_TOKEN}":
        raise HTTPException(status_code=401,detail="unauthorized")

def _load_model():
    global _model,_model_error,_loading
    if _model is not None: return _model
    with _model_lock:
        if _model is not None: return _model
        _loading=True; _model_error=None
        try:
            from llama_cpp import Llama
            base_path=hf_hub_download(repo_id=BASE_REPO,filename=BASE_FILE,token=HF_TOKEN,cache_dir=CACHE_DIR)
            lora_path=hf_hub_download(repo_id=LORA_REPO,filename=LORA_FILE,token=HF_TOKEN,cache_dir=CACHE_DIR)
            _model=Llama(model_path=base_path,lora_path=lora_path,n_ctx=N_CTX,n_threads=N_THREADS,n_threads_batch=N_THREADS,n_gpu_layers=0,logits_all=True,verbose=False)
            return _model
        except Exception as exc:
            _model_error=f"{type(exc).__name__}: {exc}"
            raise
        finally:
            _loading=False

def _warm_model():
    try: _load_model()
    except Exception: return

@app.on_event("startup")
def _startup():
    Thread(target=_warm_model,name="fingpt-model-warmup",daemon=True).start()

def _sentiment_from_text(text):
    normalized=" ".join(str(text or "").strip().lower().split())
    aliases={
        "negative":("negative","bearish"),
        "neutral":("neutral","mixed"),
        "positive":("positive","bullish"),
    }
    for label,values in aliases.items():
        if any(normalized.startswith(value) or f" {value}" in normalized for value in values):
            return label
    raise RuntimeError(f"FinGPT returned an unrecognized sentiment label: {text[:80]!r}")

def _infer_one(text):
    from llama_cpp import LlamaGrammar
    model=_load_model()
    prompt="Instruction: What is the sentiment of this news? Please choose an answer from {negative/neutral/positive}.\nInput: "+text+"\nAnswer:"
    grammar=LlamaGrammar.from_string('root ::= "negative" | "neutral" | "positive"')
    result=model(
        prompt,
        max_tokens=6,
        temperature=0.0,
        top_p=1.0,
        logprobs=5,
        echo=False,
        stop=["\n"],
        grammar=grammar,
    )
    choice=result["choices"][0]
    sentiment=_sentiment_from_text(str(choice.get("text") or ""))
    confidence=0.5
    token_logprobs=(choice.get("logprobs") or {}).get("token_logprobs") or []
    finite=[float(v) for v in token_logprobs if v is not None and math.isfinite(float(v))]
    if finite: confidence=math.exp(sum(finite)/len(finite))
    return sentiment,max(0.0,min(1.0,confidence))

@app.get("/health")
def health():
    return {"status":"ok" if _model is not None else ("error" if _model_error else "warming"),"version":APP_VERSION,"runtime":"llama.cpp-cpu","model_id":MODEL_ID,"base_gguf":f"{BASE_REPO}/{BASE_FILE}","lora_gguf":f"{LORA_REPO}/{LORA_FILE}","model_loaded":_model is not None,"loading":_loading,"error":_model_error,"grants_decision_authority":False,"grants_risk_authority":False,"grants_execution_authority":False}

@app.get("/readyz")
def readyz():
    if _model is None: raise HTTPException(status_code=503,detail=_model_error or "FinGPT model warming")
    return {"status":"ready","model_id":MODEL_ID,"runtime":"llama.cpp-cpu"}

@app.post("/infer")
def infer(request:InferenceRequest,authorization:str|None=Header(default=None)):
    _authorize(authorization)
    if request.task!="financial_sentiment": raise HTTPException(status_code=422,detail="unsupported task")
    if request.model_id!=MODEL_ID: raise HTTPException(status_code=422,detail="model_id does not match deployed FinGPT adapter")
    try:
        predictions=[{"sentiment":s,"confidence":c} for s,c in (_infer_one(d.text) for d in request.documents)]
    except Exception as exc:
        print(f"fingpt-infer-error {type(exc).__name__}: {exc}",flush=True)
        raise HTTPException(status_code=503,detail=f"{type(exc).__name__}: {exc}") from exc
    return {"model_version":MODEL_ID,"base_model":BASE_REPO,"runtime":"llama.cpp-cpu","task":request.task,"asset":request.asset.upper(),"predictions":predictions,"grants_decision_authority":False,"grants_risk_authority":False,"grants_execution_authority":False}
