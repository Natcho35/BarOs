from __future__ import annotations

import contextlib
import os
import signal
import threading
from collections.abc import Generator

import uvicorn
from uvicorn.server import HANDLED_SIGNALS


class CleanExitServer(uvicorn.Server):
    """Uvicorn server that shuts down gracefully on SIGTERM/SIGINT and exits with code 0.

    Standard uvicorn re-raises captured signals after graceful shutdown, causing
    Home Assistant Supervisor to log exit code 143 ("did not handle SIGTERM").
    """

    @contextlib.contextmanager
    def capture_signals(self) -> Generator[None, None, None]:
        if threading.current_thread() is not threading.main_thread():
            yield
            return
        original_handlers = {sig: signal.signal(sig, self.handle_exit) for sig in HANDLED_SIGNALS}
        try:
            yield
        finally:
            for sig, handler in original_handlers.items():
                signal.signal(sig, handler)


def main() -> None:
    host = os.environ.get("HOST", "0.0.0.0")
    port = int(os.environ.get("PORT", "8080"))
    config = uvicorn.Config(
        "app.main:app",
        host=host,
        port=port,
        log_level="info",
    )
    server = CleanExitServer(config)
    server.run()


if __name__ == "__main__":
    main()
