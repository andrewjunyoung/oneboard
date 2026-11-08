import "./App.css";
import React from "react";
import { BrowserRouter as Router, Routes, Route, Navigate } from "react-router-dom";
import NavBar from "./components/NavBar";
import HomePage from "./pages/HomePage";
import DemoPage from "./pages/DemoPage";
import ChinesePage from "./pages/ChinesePage";
import { CHINESE_HOME } from "./components/navLinks";

function App() {
  return (
    <Router>
    <div className="app-container">
      <NavBar />
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/demo" element={<DemoPage />} />
        <Route path={CHINESE_HOME} element={<ChinesePage dataUrl="/oracle/keystrokes.json" />} />
        <Route path="/chinese/no-xyst" element={<ChinesePage dataUrl="/oracle/keystrokes_no_XYST.json" />} />
        <Route path="/cjkv" element={<Navigate to={CHINESE_HOME} replace />} />
        <Route path="/oracle/stats" element={<Navigate to={CHINESE_HOME} replace />} />
      </Routes>
    </div>
    </Router>
  );
}

export default App;
