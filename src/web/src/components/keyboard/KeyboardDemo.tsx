import { useRef, useState } from "react";
import type { JSX } from "react";
import { SearchIcon } from "lucide-react";
import Keyboard from "./Keyboard";
import type { KeyboardHandle } from "./Keyboard";
import type { KeySequence } from "./Keylayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useStrings } from "../../i18n/LanguageContext";
import styles from "./KeyboardDemo.module.css";

function keyPath(result: KeySequence): string {
  const deadKey = result.deadKey ? `${result.deadKey.press} + ${result.deadKey.code} → ` : "";
  const keyPress = result.keyPress ? `${result.keyPress} + ` : " ";
  return `${deadKey}${keyPress}${result.code}`;
}

export default function KeyboardDemo(): JSX.Element {
  const strings = useStrings().demo;
  const keyboardRef = useRef<KeyboardHandle>(null);
  const [query, setQuery] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  const search = (): void => {
    if (!query.trim() || !keyboardRef.current) return;
    const result = keyboardRef.current.searchKeyOutput(query);
    setMessage(result ? strings.press(keyPath(result)) : strings.notFound(query));
  };

  return (
    <section id="demo" className={styles.demo}>
      <div className={styles.demoContent}>
        <h2>{strings.title}</h2>
        <p>{strings.subtitle}</p>
        <div className="mb-2.5 flex w-full gap-2">
          <Input
            type="text"
            placeholder={strings.searchPlaceholder}
            value={query}
            onChange={event => setQuery(event.target.value)}
            onKeyDown={event => event.key === "Enter" && search()}
          />
          <Button variant="outline" size="icon" onClick={search} aria-label={strings.searchPlaceholder}>
            <SearchIcon />
          </Button>
        </div>
        {message && <div className={styles.searchResponse}>{message}</div>}
        <Keyboard ref={keyboardRef} />
      </div>
    </section>
  );
}
