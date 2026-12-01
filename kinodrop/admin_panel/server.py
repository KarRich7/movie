"""Start the admin panel from this folder or any working directory."""
from pathlib import Path
import sys

PROJECT_DIR = Path(__file__).resolve().parent.parent
if str(PROJECT_DIR) not in sys.path:
    sys.path.insert(0, str(PROJECT_DIR))

from movie_parser.gui import main


if __name__ == '__main__':
    main(admin_default=True)
