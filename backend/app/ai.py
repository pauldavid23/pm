import os

from openai import OpenAI
from pydantic import BaseModel

MODEL = "openai/gpt-oss-120b"


def get_client() -> OpenAI:
    return OpenAI(
        base_url="https://openrouter.ai/api/v1",
        api_key=os.environ["OPENROUTER_API_KEY"],
    )


def ask(prompt: str) -> str:
    response = get_client().chat.completions.create(
        model=MODEL,
        messages=[{"role": "user", "content": prompt}],
    )
    return response.choices[0].message.content


def structured[T: BaseModel](messages: list[dict], response_format: type[T]) -> T:
    response = get_client().chat.completions.parse(
        model=MODEL,
        messages=messages,
        response_format=response_format,
        # only route to OpenRouter providers that support structured outputs
        extra_body={"provider": {"require_parameters": True}},
    )
    return response.choices[0].message.parsed
