# Inventory — Stock & Orders for Small Shops

A simple web app that helps small shopkeepers track stock, record sales,
and see which products are low, best-selling, or not selling.

## Tech Stack
- Frontend: HTML, CSS, JavaScript
- Backend: Flask (Python) with REST APIs
- Database: SQLite

## Features
- Create account / login (each shop has its own private data)
- Add products with quantity, a unit (pcs / kg / g / ltr / ml / pkt / dozen / box),
  price, and a low-stock alert level
- New Order pop-up: shows your 3 top sellers as tiles, everything else is searchable,
  and builds a multi-item cart. Each line has a +/- stepper shown in that item's unit
  (e.g. 2 ltr of milk, 3 kg of rice). The whole order is saved together, and if any
  single item is short on stock the entire order is rejected (nothing half-sells)
- Edit any item later: adjust name, quantity (with a +/- stepper), unit, price, or alert level
- Profile menu with a shop logo editor (upload a photo, pick a built-in design, or an emoji),
  shop name / owner name settings, and sign out
- Installable as an app: "Add to Home Screen" (PWA) so it opens like a normal phone app,
  with the app shell cached for fast loads
- Left sidebar navigation (Overview, Stock, New Order) that collapses into a
  hamburger menu on phones; profile icon with hover tooltip opens shop settings
- Dashboard with: low-stock alerts, best sellers, slow movers,
  total stock value, and total revenue

## How to Run
1. Install Python 3.8 or newer.
2. Open a terminal in this folder and install dependencies:

       pip install -r requirements.txt

3. Start the app:

       python app.py

4. Open your browser at:

       http://localhost:5000

5. Click "Open a shop", create one, then sign in.

## Installing it as a phone app (PWA)
Open the running site in Chrome on your phone (the phone must be on the same
Wi-Fi as the computer, using that computer's IP address, e.g.
http://192.168.1.5:5000). Chrome offers "Add to Home Screen", or use the
"Install app on this device" option inside the profile menu. It then opens
full-screen like a normal app. Note: install prompts need HTTPS in production;
on localhost it works for testing.

## Project Structure

    inventory_app/
    ├── app.py              # Flask backend + APIs
    ├── requirements.txt    # Python dependencies
    ├── README.md           # This file
    ├── templates/
    │   └── index.html      # Main page
    └── static/
        ├── style.css       # Styling
        └── app.js          # Frontend logic

## API Endpoints (useful for your project report)

| Method | Path               | Purpose               |
|--------|--------------------|-----------------------|
| POST   | /api/register      | Create a shop account |
| POST   | /api/login         | Log in                |
| POST   | /api/logout        | Log out               |
| GET    | /api/products      | List products         |
| POST   | /api/products      | Add a product         |
| PUT    | /api/products/{id} | Edit a product        |
| DELETE | /api/products/{id} | Delete a product      |
| POST   | /api/sell          | Record a single-item sale |
| POST   | /api/order         | Record a multi-item order (cart) |
| GET    | /api/dashboard     | Get analytics summary |

## Database Tables
- shops    — shop accounts (login info)
- products — each shop's products and stock
- sales    — every sale recorded (history)

## How It Solves the Problem
Small shopkeepers often don't know which products are running low or
which ones sell well. The app gives them a single dashboard that
answers three questions at a glance: What do I need to buy soon?
What sells well (buy again)? What isn't selling (stop buying)?
