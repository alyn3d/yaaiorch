// SPDX-FileCopyrightText: 2026 alyn3d and contributors
// SPDX-License-Identifier: GPL-3.0-only

import { useState, type ReactNode } from "react";
import { Blocks, FolderPlus, Gauge, Plug, Settings2, SlidersHorizontal, Smartphone } from "lucide-react";
import { DialogShell } from "./Dialog";
import { McpServers } from "./McpServers";
import { PluginStore } from "./PluginStore";
import { DefaultSettings } from "./Settings";
import type { Profile } from "./types";

export type SettingsSection = "general" | "limits" | "defaults" | "mcp" | "plugins" | "remote";

const SECTIONS: { id: SettingsSection; label: string; icon: ReactNode }[] = [
  { id: "general", label: "General", icon: <SlidersHorizontal size={15} aria-hidden /> },
  { id: "limits", label: "Limits", icon: <Gauge size={15} aria-hidden /> },
  { id: "defaults", label: "New repos", icon: <FolderPlus size={15} aria-hidden /> },
  { id: "mcp", label: "MCP servers", icon: <Plug size={15} aria-hidden /> },
  { id: "plugins", label: "Plugins", icon: <Blocks size={15} aria-hidden /> },
  { id: "remote", label: "Remote access", icon: <Smartphone size={15} aria-hidden /> },
];

/**
 * The app's settings (sidebar ⚙, PC only): General (parallel runs, notifications, keep awake), Limits (daily budgets and
 * usage caps per account), New repos (the run settings a repo starts with), each Claude account's MCP servers and
 * plugins, and Remote access. General, Limits and Remote come from App, which owns that state. A repo's own run settings stay on its page.
 */
export function SettingsDialog({
  initial = "general",
  general,
  limits,
  remote,
  profiles,
  repos,
  currentRepo,
  profileOfRepo,
  onAccounts,
  onClose,
}: {
  initial?: SettingsSection;
  general: ReactNode;
  limits: ReactNode;
  remote: ReactNode;
  profiles: Profile[];
  repos: string[];
  currentRepo: string | null;
  profileOfRepo: (repo: string) => string | null;
  onAccounts: () => void;
  onClose: () => void;
}) {
  const [section, setSection] = useState<SettingsSection>(initial);
  return (
    <DialogShell
      id="settings"
      icon={<Settings2 size={20} />}
      title="Settings"
      subtitle="For the whole app; each repo's run settings are on its page"
      className="settings-dialog"
      onClose={onClose}
      footer={
        <>
          <span className="spacer" />
          <button className="primary" onClick={onClose}>
            Done
          </button>
        </>
      }
    >
      <div className="settings-layout">
        <nav className="settings-nav" aria-label="Settings sections">
          {SECTIONS.map((s) => (
            <button
              key={s.id}
              className={`settings-tab${section === s.id ? " is-active" : ""}`}
              aria-current={section === s.id ? "page" : undefined}
              onClick={() => setSection(s.id)}
            >
              {s.icon}
              {s.label}
            </button>
          ))}
        </nav>
        <div className="settings-content">
          {section === "general" && <div className="settings-general">{general}</div>}
          {section === "limits" && limits}
          {section === "defaults" && <DefaultSettings />}
          {section === "remote" && remote}
          {section === "mcp" && (
            <McpServers
              profiles={profiles}
              repos={repos}
              initialRepo={currentRepo}
              profileOfRepo={profileOfRepo}
              onAccounts={() => {
                onClose();
                onAccounts();
              }}
            />
          )}
          {section === "plugins" && (
            <PluginStore
              profiles={profiles}
              initialProfile={currentRepo ? profileOfRepo(currentRepo) : null}
              onAccounts={() => {
                onClose();
                onAccounts();
              }}
            />
          )}
        </div>
      </div>
    </DialogShell>
  );
}
