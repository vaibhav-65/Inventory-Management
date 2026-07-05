# ============================================================
#  PythonAnywhere WSGI configuration for the Inventory app
# ============================================================
#
# IMPORTANT:
# Do NOT upload this file as-is. Instead, open the WSGI file that
# PythonAnywhere creates for you (on the "Web" tab there is a link
# to it, named something like:
#     /var/www/YOURUSERNAME_pythonanywhere_com_wsgi.py
# ), DELETE everything inside it, and PASTE the code below.
#
# Then change "YOURUSERNAME" to your real PythonAnywhere username
# in the project_home path.
# ============================================================

import sys

# 1. Tell PythonAnywhere where your project folder is.
#    Change YOURUSERNAME to your PythonAnywhere username.
project_home = "/home/YOURUSERNAME/inventory_app"
if project_home not in sys.path:
    sys.path.insert(0, project_home)

# 2. Import your Flask app object and expose it as "application".
#    (app.py defines a variable called "app".)
from app import app as application
