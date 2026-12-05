from functools import lru_cache
from pathlib import Path

from fastapi import HTTPException

from app.core.config import settings

MODEL = "sentence-transformers/all-MiniLM-L6-v2"
MODEL_FILE = "onnx/model.onnx"
TOKEN_LIMIT = 256


@lru_cache(maxsize=1)
def load_encoder():
    from onnxruntime import InferenceSession, SessionOptions
    from tokenizers import Tokenizer

    model_dir = Path(settings.semantic_model_dir or Path(__file__).resolve().parents[1] / ".models")
    model_file = model_dir / MODEL_FILE
    tokenizer_file = model_dir / "tokenizer.json"
    if not model_file.is_file() or not tokenizer_file.is_file():
        raise FileNotFoundError(model_dir)
    tokenizer = Tokenizer.from_file(str(tokenizer_file))
    tokenizer.enable_truncation(max_length=TOKEN_LIMIT)
    tokenizer.enable_padding()
    options = SessionOptions()
    options.intra_op_num_threads = 2
    encoder = InferenceSession(
        str(model_file), sess_options=options, providers=["CPUExecutionProvider"]
    )
    return tokenizer, encoder


def encode(texts: list[str]):
    try:
        import numpy as np

        tokenizer, encoder = load_encoder()
    except (ImportError, OSError, RuntimeError) as error:
        raise HTTPException(503, "The local semantic model is unavailable. Try Shared words.") from error

    batches = []
    input_names = {item.name for item in encoder.get_inputs()}
    for start in range(0, len(texts), 16):
        tokens = tokenizer.encode_batch(texts[start:start + 16])
        mask = np.array([token.attention_mask for token in tokens], dtype=np.int64)
        inputs = {
            "input_ids": np.array([token.ids for token in tokens], dtype=np.int64),
            "attention_mask": mask,
            "token_type_ids": np.array([token.type_ids for token in tokens], dtype=np.int64),
        }
        streamed = {name: inputs[name] for name in input_names}
        hidden, = encoder.run(["last_hidden_state"], streamed)
        pooled = (hidden * mask[..., None]).sum(axis=1) / mask.sum(axis=1, keepdims=True)
        batches.append(pooled / np.maximum(np.linalg.norm(pooled, axis=1, keepdims=True), 1e-12))
    return np.concatenate(batches)
