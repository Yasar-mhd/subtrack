# Subtrack

A responsive subscription tracker with a futuristic editorial dashboard. Built with browser-native HTML, CSS, and JavaScript; no build step or package install is required.

## Run locally

From this folder, run:

```powershell
python -m http.server 3000
```

Then open [http://localhost:3000](http://localhost:3000). If port 3000 is already in use, choose another port, such as `4173`.

## Features

- Overview with active recurring costs, annualized totals, upcoming renewals, and a six-month scheduled-charge forecast.
- Add and edit subscriptions with price, currency, billing interval, next charge, category, and notes.
- Pause, resume, and delete subscriptions.
- Search and filter the subscription list.
- Monthly calendar with scheduled charge markers and a charge agenda.
- Preferred currency for new entries and configurable week start.
- Local JSON data export and clearly labeled sample data.
- Responsive mobile navigation, reduced-motion support, accessible dialog behavior, and keyboard-friendly controls.

## Data and limitations

Subscription data is saved in this browser using local storage. It does not sync between devices and is not encrypted by the app. Sample subscriptions are provided on first launch so the dashboard is immediately visible; choose **Clear sample data** to start with an empty list. Each subscription keeps its own currency. Totals are grouped by currency and are never converted. The app does not connect to banks, cancel subscriptions, or send reminders.

Google Fonts are used when a network connection is available; system fonts are used as a fallback.
