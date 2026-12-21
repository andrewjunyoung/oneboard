import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { isEditableTarget } from "./keyboard/physicalKeys";

const HOME = "/";
const SHORTCUT_KEY = "a";

export default function HomeShortcut(): null {
  const navigate = useNavigate();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      const hasModifier = event.metaKey || event.ctrlKey;
      if (!hasModifier || event.altKey || event.shiftKey) return;
      if (event.key.toLowerCase() !== SHORTCUT_KEY || isEditableTarget(event.target)) return;
      event.preventDefault();
      navigate(HOME);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [navigate]);

  return null;
}
