import pytest

from app import ai


@pytest.mark.integration
def test_openrouter_round_trip():
    answer = ai.ask("What is 2+2? Reply with just the number.")
    assert "4" in answer
