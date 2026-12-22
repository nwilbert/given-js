# The pytest-given that Given.js runs, locked by version and hash in pytest-given.py.lock.
# After a change here: uv lock --script packages/core/pytest-given/pytest-given.py
#
# /// script
# requires-python = ">=3.14"
# dependencies = ["pytest-given==0.7.2"]
#
# [tool.uv]
# exclude-newer = "7 days"
# exclude-newer-package = { pytest-given = false }
# # The lock has no hash of what a build from source would install.
# no-build = true
# ///
import sys
from importlib.metadata import entry_points

# Its usage messages name the command by this.
sys.argv[0] = "pytest-given"
(command,) = entry_points(group="console_scripts", name="pytest-given")
sys.exit(command.load()())
