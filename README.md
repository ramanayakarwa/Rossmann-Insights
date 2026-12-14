# Rossmann Insights

Retail Sales Forecasting and Decision Support System  
Honours capstone group project

## Run in VS Code

1. Install Python 3 and Visual Studio Code.
2. Extract the complete folder, then use **File > Open Folder** in VS Code to open **Rossmann-Insights-Team**.
3. Select **Terminal > Run Build Task** or press **Ctrl+Shift+B** and choose **Run Rossmann Insights**.
4. Open **http://localhost:8000/** in your browser. Keep the terminal running while using the app.

Alternatively, press **F5** and choose **Open Rossmann Insights** to run the task and open an Edge debugging session. If VS Code asks about Workspace Trust, review the folder and trust it to enable its tasks.

On Windows, you can also double-click **Start App.bat** to run the app and open a browser.

## Run from a terminal

From this folder, run:

```powershell
python start_local.py --open
```

If the Python launcher is installed instead, use `py -3 start_local.py --open`. On macOS or Linux, use `python3 start_local.py --open`.

If port 8000 is occupied, stop the existing server or run `python start_local.py --port 8001 --open`. In that case, open **http://localhost:8001/**.

Stop the server with **Ctrl+C** in its terminal. When running through a VS Code task, use **Terminal > Terminate Task**.

## Share with teammates

Send **Rossmann-Insights-Team.zip**, or copy this entire folder. Each teammate extracts it, opens it in VS Code and runs the same steps on their own computer. Each localhost address points to the computer running its server.

The app uses Python's standard library to serve its files. All dashboard data is included. No package installation is required to run this copy.

## Folder contents

- `public/index.html` is the web app entry page.
- `public/style.css` contains the responsive layout and styling.
- `public/app.js` contains navigation, filtering, charts and scenario controls.
- `public/data/` contains the complete historical aggregates, store details, model evaluation, SHAP images and paired forecast values.
- `start_local.py` runs the local HTTP server.
- `.vscode/` contains the launch configuration and default run task.

Edit the HTML, CSS or JavaScript in VS Code, save and refresh the browser to see changes.

## What the app provides

Overview, store analysis, promotion analysis, forecasts, holiday and seasonal analysis, recommendations, and a promotion what-if simulator. Historical coverage runs from January 2013 through July 2015. Prepared future predictions cover August 1 through September 17, 2015.

This shareable web folder contains the existing dashboard and its prepared data. Model training, new-date inference and rebuilding the data snapshot use the full research project, which is maintained separately.
