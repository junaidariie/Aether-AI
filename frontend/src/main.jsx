import React from "react";
import { createRoot } from "react-dom/client";
import { MotionConfig } from "motion/react";
import App from "./App";
import "./styles/base.css";
import "./styles/workspace.css";
import "./styles/answers.css";
import "./styles/mobile.css";
createRoot(document.getElementById("root")).render(
  <MotionConfig reducedMotion="user" transition={{ duration: 0.16 }}>
    <App />
  </MotionConfig>,
);
