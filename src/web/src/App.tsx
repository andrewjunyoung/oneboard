import "./App.css";
import { BrowserRouter as Router, Routes, Route, Navigate } from "react-router-dom";
import NavBar from "./components/NavBar";
import { LanguageProvider } from "./i18n/LanguageContext";
import HomePage from "./pages/HomePage";
import HomeShortcut from "./components/HomeShortcut";
import SiteBackground from "./components/background/SiteBackground";
import ChinesePage from "./pages/ChinesePage";
import ChineseCheatsheetPage from "./pages/ChineseCheatsheetPage";
import { KEYSTROKES, KEYSTROKES_WITHOUT_MODIFIERS } from "./components/oracle/generatedData";
import { CHINESE_CHEATSHEET, CHINESE_HOME } from "./components/navLinks";

const CHINESE_WITHOUT_MODIFIERS = `${CHINESE_HOME}/no-xyst`;

const REDIRECTS: [from: string, to: string][] = [
  ["/demo", "/"],
  ["/cjkv", CHINESE_HOME],
  ["/oracle/stats", CHINESE_HOME],
  ["/chinese/stats", CHINESE_HOME],
  ["/chinese/stats/no-xyst", CHINESE_WITHOUT_MODIFIERS],
  ["/oracle/cheatsheet.html", CHINESE_CHEATSHEET],
  ["/oracle/comparison.html", CHINESE_HOME],
  ["/oracle/components.html", CHINESE_HOME],
];

function App() {
  return (
    <LanguageProvider>
      <Router>
        <HomeShortcut />
        <SiteBackground />
        <div className="app-container">
          <NavBar />
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path={CHINESE_HOME} element={<ChinesePage key="all" data={KEYSTROKES} />} />
            <Route
              path={CHINESE_WITHOUT_MODIFIERS}
              element={<ChinesePage key="no-xyst" data={KEYSTROKES_WITHOUT_MODIFIERS} />}
            />
            <Route path={CHINESE_CHEATSHEET} element={<ChineseCheatsheetPage />} />
            {REDIRECTS.map(([from, to]) => (
              <Route key={from} path={from} element={<Navigate to={to} replace />} />
            ))}
          </Routes>
        </div>
      </Router>
    </LanguageProvider>
  );
}

export default App;
