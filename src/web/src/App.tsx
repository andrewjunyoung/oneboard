import "./App.css";
import { BrowserRouter as Router, Routes, Route, Navigate } from "react-router-dom";
import NavBar from "./components/NavBar";
import { LanguageProvider } from "./i18n/LanguageContext";
import HomePage from "./pages/HomePage";
import DemoPage from "./pages/DemoPage";
import ChinesePage from "./pages/ChinesePage";
import ChineseStatsPage from "./pages/ChineseStatsPage";
import ChineseCheatsheetPage from "./pages/ChineseCheatsheetPage";
import { KEYSTROKES, KEYSTROKES_WITHOUT_MODIFIERS } from "./components/oracle/generatedData";
import { CHINESE_CHEATSHEET, CHINESE_HOME, CHINESE_STATS } from "./components/navLinks";

const STATS_WITHOUT_MODIFIERS = `${CHINESE_STATS}/no-xyst`;

const REDIRECTS: [from: string, to: string][] = [
  ["/cjkv", CHINESE_HOME],
  ["/oracle/stats", CHINESE_STATS],
  ["/chinese/no-xyst", STATS_WITHOUT_MODIFIERS],
  ["/oracle/cheatsheet.html", CHINESE_CHEATSHEET],
  ["/oracle/comparison.html", CHINESE_STATS],
  ["/oracle/components.html", CHINESE_STATS],
];

function App() {
  return (
    <LanguageProvider>
      <Router>
        <div className="app-container">
          <NavBar />
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/demo" element={<DemoPage />} />
            <Route path={CHINESE_HOME} element={<ChinesePage />} />
            <Route path={CHINESE_STATS} element={<ChineseStatsPage key="all" data={KEYSTROKES} />} />
            <Route
              path={STATS_WITHOUT_MODIFIERS}
              element={<ChineseStatsPage key="no-xyst" data={KEYSTROKES_WITHOUT_MODIFIERS} />}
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
