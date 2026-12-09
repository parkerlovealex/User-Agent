"use client";

import { useState, type FormEvent } from "react";
import { calculateSubnet } from "@/lib/subnet";
import { SubnetResult } from "./tool-results";
import styles from "./tools.module.css";

const INVALID = "Enter an IPv4 or IPv6 address followed by a valid CIDR prefix.";

export function SubnetForm() {
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState<ReturnType<typeof calculateSubnet>>(null);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const calculated = calculateSubnet(input);
    setResult(calculated);
    setError(calculated ? "" : INVALID);
  }

  return (
    <>
      <form className={styles.panel} onSubmit={submit} noValidate>
        <div className={styles.field}>
          <label htmlFor="subnet-input">IP address and CIDR prefix</label>
          <input
            id="subnet-input"
            value={input}
            onChange={(event) => {
              setInput(event.target.value);
              setError("");
              setResult(null);
            }}
            onBlur={() => {
              if (input) setError(calculateSubnet(input) ? "" : INVALID);
            }}
            maxLength={49}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            required
            aria-invalid={Boolean(error)}
            aria-describedby="subnet-help subnet-error"
          />
          <p id="subnet-help" className={styles.note}>
            Examples: 192.168.1.25/24 or 2001:db8::1/64. IPv4 prefixes range from 0 to
            32; IPv6 from 0 to 128.
          </p>
        </div>
        <p className={styles.error} id="subnet-error" role="alert">
          {error}
        </p>
        <button className={styles.button} type="submit">
          Calculate subnet
        </button>
      </form>
      {result && <SubnetResult result={result} />}
    </>
  );
}
