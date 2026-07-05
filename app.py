from flask import Flask, request, jsonify, session, send_from_directory
import sqlite3
import os
from werkzeug.security import generate_password_hash, check_password_hash
from datetime import datetime
from functools import wraps

app = Flask(__name__, static_folder="static", template_folder="templates")
app.secret_key = os.environ.get("SECRET_KEY", "change-this-secret-key-in-production")

# Store the database next to this file, so it works no matter what the
# current working directory is (important on hosting like PythonAnywhere).
DB = os.path.join(os.path.dirname(os.path.abspath(__file__)), "inventory.db")


# ---------- Database setup ----------
def get_db():
    conn = sqlite3.connect(DB)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    conn = get_db()
    c = conn.cursor()
    c.execute("""
        CREATE TABLE IF NOT EXISTS shops (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            shop_name TEXT NOT NULL,
            owner_name TEXT,
            username TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            logo TEXT DEFAULT ''
        )
    """)
    # migrate older databases that predate the logo column
    cols = [r[1] for r in c.execute("PRAGMA table_info(shops)").fetchall()]
    if "logo" not in cols:
        c.execute("ALTER TABLE shops ADD COLUMN logo TEXT DEFAULT ''")
    c.execute("""
        CREATE TABLE IF NOT EXISTS products (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            shop_id INTEGER NOT NULL,
            name TEXT NOT NULL,
            quantity INTEGER NOT NULL DEFAULT 0,
            price REAL NOT NULL DEFAULT 0,
            low_stock_threshold INTEGER NOT NULL DEFAULT 5,
            total_sold INTEGER NOT NULL DEFAULT 0,
            unit TEXT NOT NULL DEFAULT 'pcs',
            FOREIGN KEY (shop_id) REFERENCES shops (id)
        )
    """)
    # migrate older databases that predate the unit column
    pcols = [r[1] for r in c.execute("PRAGMA table_info(products)").fetchall()]
    if "unit" not in pcols:
        c.execute("ALTER TABLE products ADD COLUMN unit TEXT NOT NULL DEFAULT 'pcs'")
    c.execute("""
        CREATE TABLE IF NOT EXISTS sales (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            shop_id INTEGER NOT NULL,
            product_id INTEGER NOT NULL,
            quantity INTEGER NOT NULL,
            sale_price REAL NOT NULL,
            sold_at TEXT NOT NULL,
            FOREIGN KEY (product_id) REFERENCES products (id)
        )
    """)
    conn.commit()
    conn.close()


# ---------- Auth helper ----------
def login_required(f):
    @wraps(f)
    def wrapper(*args, **kwargs):
        if "shop_id" not in session:
            return jsonify({"error": "Not logged in"}), 401
        return f(*args, **kwargs)
    return wrapper


# ---------- Serve frontend ----------
@app.route("/")
def index():
    return send_from_directory("templates", "index.html")


# Service workers must be served from the root to control the whole site.
@app.route("/sw.js")
def service_worker():
    resp = send_from_directory("static", "sw.js")
    resp.headers["Content-Type"] = "application/javascript"
    resp.headers["Cache-Control"] = "no-cache"
    return resp


# ---------- Auth APIs ----------
@app.route("/api/register", methods=["POST"])
def register():
    data = request.json
    shop_name = (data.get("shop_name") or "").strip()
    owner_name = (data.get("owner_name") or "").strip()
    username = (data.get("username") or "").strip()
    password = data.get("password") or ""

    if not shop_name or not username or not password:
        return jsonify({"error": "Shop name, username and password are required"}), 400

    conn = get_db()
    try:
        conn.execute(
            "INSERT INTO shops (shop_name, owner_name, username, password) VALUES (?, ?, ?, ?)",
            (shop_name, owner_name, username, generate_password_hash(password)),
        )
        conn.commit()
    except sqlite3.IntegrityError:
        conn.close()
        return jsonify({"error": "Username already taken"}), 400
    conn.close()
    return jsonify({"message": "Account created successfully"}), 201


@app.route("/api/login", methods=["POST"])
def login():
    data = request.json
    username = (data.get("username") or "").strip()
    password = data.get("password") or ""

    conn = get_db()
    shop = conn.execute("SELECT * FROM shops WHERE username = ?", (username,)).fetchone()
    conn.close()

    if shop and check_password_hash(shop["password"], password):
        session["shop_id"] = shop["id"]
        session["shop_name"] = shop["shop_name"]
        return jsonify({
            "message": "Logged in",
            "shop_name": shop["shop_name"],
            "logo": shop["logo"] or "",
        })
    return jsonify({"error": "Invalid username or password"}), 401


@app.route("/api/logout", methods=["POST"])
def logout():
    session.clear()
    return jsonify({"message": "Logged out"})


@app.route("/api/me")
def me():
    if "shop_id" in session:
        conn = get_db()
        shop = conn.execute(
            "SELECT shop_name, owner_name, logo FROM shops WHERE id = ?",
            (session["shop_id"],),
        ).fetchone()
        conn.close()
        return jsonify({
            "logged_in": True,
            "shop_name": shop["shop_name"],
            "owner_name": shop["owner_name"] or "",
            "logo": shop["logo"] or "",
        })
    return jsonify({"logged_in": False})


@app.route("/api/profile", methods=["POST"])
@login_required
def update_profile():
    data = request.json
    conn = get_db()
    shop = conn.execute(
        "SELECT * FROM shops WHERE id = ?", (session["shop_id"],)
    ).fetchone()

    shop_name = (data.get("shop_name") or shop["shop_name"]).strip()
    owner_name = (data.get("owner_name") if data.get("owner_name") is not None else shop["owner_name"])
    logo = data.get("logo") if data.get("logo") is not None else shop["logo"]

    if not shop_name:
        conn.close()
        return jsonify({"error": "Shop name can't be empty"}), 400

    # keep logo payloads sane (uploaded images are stored as data URLs)
    if logo and len(logo) > 800_000:
        conn.close()
        return jsonify({"error": "That image is too large. Try a smaller photo."}), 400

    conn.execute(
        "UPDATE shops SET shop_name = ?, owner_name = ?, logo = ? WHERE id = ?",
        (shop_name, owner_name, logo, session["shop_id"]),
    )
    conn.commit()
    conn.close()
    session["shop_name"] = shop_name
    return jsonify({"message": "Profile updated", "shop_name": shop_name, "logo": logo or ""})


# ---------- Product APIs ----------
@app.route("/api/products", methods=["GET"])
@login_required
def get_products():
    conn = get_db()
    rows = conn.execute(
        "SELECT * FROM products WHERE shop_id = ? ORDER BY name",
        (session["shop_id"],),
    ).fetchall()
    conn.close()
    return jsonify([dict(r) for r in rows])


@app.route("/api/products", methods=["POST"])
@login_required
def add_product():
    data = request.json
    name = (data.get("name") or "").strip()
    try:
        quantity = int(data.get("quantity", 0))
        price = float(data.get("price", 0))
        threshold = int(data.get("low_stock_threshold", 5))
    except (ValueError, TypeError):
        return jsonify({"error": "Quantity, price and threshold must be numbers"}), 400

    if not name:
        return jsonify({"error": "Product name is required"}), 400

    unit = (data.get("unit") or "pcs").strip() or "pcs"

    conn = get_db()
    conn.execute(
        "INSERT INTO products (shop_id, name, quantity, price, low_stock_threshold, unit) VALUES (?, ?, ?, ?, ?, ?)",
        (session["shop_id"], name, quantity, price, threshold, unit),
    )
    conn.commit()
    conn.close()
    return jsonify({"message": "Product added"}), 201


@app.route("/api/products/<int:pid>", methods=["PUT"])
@login_required
def update_product(pid):
    data = request.json
    conn = get_db()
    prod = conn.execute(
        "SELECT * FROM products WHERE id = ? AND shop_id = ?", (pid, session["shop_id"])
    ).fetchone()
    if not prod:
        conn.close()
        return jsonify({"error": "Product not found"}), 404

    name = (data.get("name") or prod["name"]).strip()
    unit = (data.get("unit") or prod["unit"] or "pcs").strip() or "pcs"
    try:
        quantity = int(data.get("quantity", prod["quantity"]))
        price = float(data.get("price", prod["price"]))
        threshold = int(data.get("low_stock_threshold", prod["low_stock_threshold"]))
    except (ValueError, TypeError):
        conn.close()
        return jsonify({"error": "Invalid numbers"}), 400

    conn.execute(
        "UPDATE products SET name=?, quantity=?, price=?, low_stock_threshold=?, unit=? WHERE id=?",
        (name, quantity, price, threshold, unit, pid),
    )
    conn.commit()
    conn.close()
    return jsonify({"message": "Product updated"})


@app.route("/api/products/<int:pid>", methods=["DELETE"])
@login_required
def delete_product(pid):
    conn = get_db()
    conn.execute(
        "DELETE FROM products WHERE id = ? AND shop_id = ?", (pid, session["shop_id"])
    )
    conn.commit()
    conn.close()
    return jsonify({"message": "Product deleted"})


# ---------- Sale API ----------
@app.route("/api/sell", methods=["POST"])
@login_required
def sell():
    data = request.json
    try:
        pid = int(data.get("product_id"))
        qty = int(data.get("quantity"))
    except (ValueError, TypeError):
        return jsonify({"error": "Invalid product or quantity"}), 400

    if qty <= 0:
        return jsonify({"error": "Quantity must be greater than 0"}), 400

    conn = get_db()
    prod = conn.execute(
        "SELECT * FROM products WHERE id = ? AND shop_id = ?", (pid, session["shop_id"])
    ).fetchone()
    if not prod:
        conn.close()
        return jsonify({"error": "Product not found"}), 404
    if prod["quantity"] < qty:
        conn.close()
        return jsonify({"error": f"Only {prod['quantity']} left in stock"}), 400

    conn.execute(
        "UPDATE products SET quantity = quantity - ?, total_sold = total_sold + ? WHERE id = ?",
        (qty, qty, pid),
    )
    conn.execute(
        "INSERT INTO sales (shop_id, product_id, quantity, sale_price, sold_at) VALUES (?, ?, ?, ?, ?)",
        (session["shop_id"], pid, qty, prod["price"] * qty, datetime.now().isoformat()),
    )
    conn.commit()
    conn.close()
    return jsonify({
        "message": "Order placed",
        "product": prod["name"],
        "quantity": qty,
        "total": round(prod["price"] * qty, 2),
        "remaining": prod["quantity"] - qty,
    })


# ---------- Multi-item order API ----------
@app.route("/api/order", methods=["POST"])
@login_required
def create_order():
    data = request.json or {}
    items = data.get("items") or []
    if not items:
        return jsonify({"error": "Add at least one item to the order"}), 400

    conn = get_db()
    sid = session["shop_id"]

    # First pass: validate everything before changing any stock.
    resolved = []
    for it in items:
        try:
            pid = int(it.get("product_id"))
            qty = int(it.get("quantity"))
        except (ValueError, TypeError):
            conn.close()
            return jsonify({"error": "Invalid item in order"}), 400
        if qty <= 0:
            conn.close()
            return jsonify({"error": "Quantities must be greater than 0"}), 400
        prod = conn.execute(
            "SELECT * FROM products WHERE id = ? AND shop_id = ?", (pid, sid)
        ).fetchone()
        if not prod:
            conn.close()
            return jsonify({"error": "One of the items was not found"}), 404
        if prod["quantity"] < qty:
            conn.close()
            return jsonify({"error": f"Only {prod['quantity']} {prod['unit']} of {prod['name']} left"}), 400
        resolved.append((prod, qty))

    # Second pass: apply the sale.
    now = datetime.now().isoformat()
    grand_total = 0
    for prod, qty in resolved:
        line_total = prod["price"] * qty
        grand_total += line_total
        conn.execute(
            "UPDATE products SET quantity = quantity - ?, total_sold = total_sold + ? WHERE id = ?",
            (qty, qty, prod["id"]),
        )
        conn.execute(
            "INSERT INTO sales (shop_id, product_id, quantity, sale_price, sold_at) VALUES (?, ?, ?, ?, ?)",
            (sid, prod["id"], qty, line_total, now),
        )
    conn.commit()
    conn.close()
    return jsonify({
        "message": "Order placed",
        "item_count": len(resolved),
        "total": round(grand_total, 2),
    })


# ---------- Recent orders API ----------
@app.route("/api/orders")
@login_required
def recent_orders():
    conn = get_db()
    rows = conn.execute(
        """SELECT s.id, s.quantity, s.sale_price, s.sold_at, p.name
           FROM sales s JOIN products p ON s.product_id = p.id
           WHERE s.shop_id = ? ORDER BY s.id DESC LIMIT 15""",
        (session["shop_id"],),
    ).fetchall()
    conn.close()
    return jsonify([dict(r) for r in rows])


# ---------- Dashboard / analytics API ----------
@app.route("/api/dashboard")
@login_required
def dashboard():
    conn = get_db()
    sid = session["shop_id"]
    products = conn.execute("SELECT * FROM products WHERE shop_id = ?", (sid,)).fetchall()

    total_products = len(products)
    total_stock_value = sum(p["quantity"] * p["price"] for p in products)
    low_stock = [dict(p) for p in products if p["quantity"] <= p["low_stock_threshold"]]

    sorted_by_sold = sorted(products, key=lambda p: p["total_sold"], reverse=True)
    best_sellers = [dict(p) for p in sorted_by_sold if p["total_sold"] > 0][:5]
    slow_movers = [dict(p) for p in sorted(products, key=lambda p: p["total_sold"]) if p["total_sold"] == 0][:5]

    total_revenue = conn.execute(
        "SELECT COALESCE(SUM(sale_price), 0) as r FROM sales WHERE shop_id = ?", (sid,)
    ).fetchone()["r"]

    conn.close()
    return jsonify({
        "total_products": total_products,
        "total_stock_value": round(total_stock_value, 2),
        "total_revenue": round(total_revenue, 2),
        "low_stock": low_stock,
        "best_sellers": best_sellers,
        "slow_movers": slow_movers,
    })


# Initialise the database tables as soon as the app is loaded, so that the
# database is ready whether the app is started directly or imported by a
# WSGI server (such as the one PythonAnywhere uses).
init_db()


if __name__ == "__main__":
    app.run(debug=True, port=5000)
