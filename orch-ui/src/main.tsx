// SPDX-FileCopyrightText: 2026 alyn3d and contributors
// SPDX-License-Identifier: GPL-3.0-only

import { createRoot } from "react-dom/client";
import { App } from "./App";
import { Pair } from "./Pair";
// The UI font, bundled (OFL-1.1): no network, the same on every OS.
import "@fontsource-variable/inter";
import "./App.scss";
import { lockWebview } from "./desktop";

lockWebview();

// A phone opening the pairing link from the PC's QR code gets the pairing page; everything else is the app.
createRoot(document.getElementById("root")!).render(location.pathname === "/pair" ? <Pair /> : <App />);
