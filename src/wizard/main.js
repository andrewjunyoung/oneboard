import { app, BrowserWindow, ipcMain, dialog } from "electron";
import path from "path";
import fs from "fs";
import { exec } from "child_process";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let mainWindow;
let bundledLayoutPath;

function createWindow() {
  bundledLayoutPath = path.join(__dirname, "../static/iso_odvorak.keylayout");

  if (app.isPackaged) {
    bundledLayoutPath = path.join(
      process.resourcesPath,
      "static/iso_odvorak.keylayout"
    );
  }

  mainWindow = new BrowserWindow({
    width: 700,
    height: 500,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
    },
    resizable: false,
    title: "Oneboard Installer",
  });

  mainWindow.loadFile(path.join(__dirname, "index.html"));
}

app.whenReady().then(createWindow);

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

ipcMain.on("install-keyboard-mac", (event, layoutPath) => {
  try {
    const sourcePath = layoutPath || bundledLayoutPath;

    const userKeyboardDir = path.join(
      app.getPath("home"),
      "Library/Keyboard Layouts"
    );

    if (!fs.existsSync(userKeyboardDir)) {
      fs.mkdirSync(userKeyboardDir, { recursive: true });
    }

    const layoutFileName = path.basename(sourcePath);
    const destPath = path.join(userKeyboardDir, layoutFileName);

    fs.copyFileSync(sourcePath, destPath);

    event.reply("installation-result", {
      success: true,
      message:
        "Keyboard layout successfully installed! You need to log out and log back in for the changes to take effect.",
    });
  } catch (error) {
    event.reply("installation-result", {
      success: false,
      message: `Error installing keyboard layout: ${error.message}`,
    });
  }
});

ipcMain.on("install-keyboard-windows", (event, layoutPath) => {
  event.reply("installation-result", {
    success: false,
    message:
      "Windows installation is not supported in this version. Please follow the manual installation instructions.",
  });
});

ipcMain.handle("select-layout-file", async () => {
  const result = await dialog.showOpenDialog({
    properties: ["openFile"],
    filters: [{ name: "Keyboard Layout Files", extensions: ["keylayout"] }],
  });

  if (result.canceled) {
    return null;
  } else {
    return result.filePaths[0];
  }
});
