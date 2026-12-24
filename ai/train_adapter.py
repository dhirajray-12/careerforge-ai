"""Optional offline LoRA experiment on explicitly supplied, consented examples."""

import argparse
import json
from pathlib import Path


def train(args):
    import torch
    from peft import LoraConfig, get_peft_model, prepare_model_for_kbit_training
    from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig

    tokenizer = AutoTokenizer.from_pretrained(args.model, local_files_only=True)
    opts = {}
    if args.qlora:
        if not torch.cuda.is_available():
            raise RuntimeError("QLoRA needs a supported GPU")
        opts.update(
            quantization_config=BitsAndBytesConfig(
                load_in_4bit=True, bnb_4bit_quant_type="nf4"
            ),
            device_map="auto",
        )
    model = AutoModelForCausalLM.from_pretrained(
        args.model, local_files_only=True, **opts
    )
    if args.qlora:
        model = prepare_model_for_kbit_training(model)
    model = get_peft_model(
        model,
        LoraConfig(
            task_type="CAUSAL_LM", target_modules="all-linear", r=8, lora_alpha=16
        ),
    )
    model.train()
    optimizer = torch.optim.AdamW(
        (p for p in model.parameters() if p.requires_grad), lr=1e-4
    )
    count = 0
    with open(args.approved_data) as lines:
        for line in lines:
            row = json.loads(line)
            prompt = tokenizer.encode(row["prompt"], truncation=True, max_length=768)
            response = tokenizer.encode(
                row["completion"],
                add_special_tokens=False,
                truncation=True,
                max_length=255,
            )
            if not prompt or not response:
                raise ValueError("Empty example")
            if tokenizer.eos_token_id is not None:
                response.append(tokenizer.eos_token_id)
            ids = torch.tensor([prompt + response], device=model.device)
            labels = ids.clone()
            labels[:, : len(prompt)] = -100
            optimizer.zero_grad()
            loss = model(input_ids=ids, labels=labels).loss
            if not torch.isfinite(loss):
                raise RuntimeError("Unstable loss")
            loss.backward()
            optimizer.step()
            count += 1
    if not count:
        raise ValueError("No examples")
    model.save_pretrained(args.output)
    tokenizer.save_pretrained(args.output)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", required=True, type=Path)
    parser.add_argument("--approved-data", required=True, type=Path)
    parser.add_argument("--output", default="adapters/practice", type=Path)
    parser.add_argument("--qlora", action="store_true")
    args = parser.parse_args()
    if args.output.exists():
        parser.error("Use a new output directory")
    train(args)
