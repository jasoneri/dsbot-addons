// @segment: header
/*
 * Browser integration for group forking, merging, and lineage navigation.
 *
 * All data comes from the plugin's authenticated HTTP routes. The client never
 * writes host state files or session event streams. It augments the existing
 * context menu and group info panel without replacing native host controls.
 */
window.__ModuleLoader__.load({
  id: "dsbot-group-tree",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

    const React = require("react");
    const ReactDOM = require("react-dom");
    const h = React.createElement;
    const { useEffect, useRef, useState, useSyncExternalStore } = React;

    // Cordis service names; package-level client inject entries control loading.
    const inject = ["slots", "uiWorkspace", "sessions"];

    // Components cannot access apply()'s context, so share the required services
    // through the factory closure without assuming optional shims provide them.
    let services = { uiWorkspace: null, sessions: null };

    // Cancel navigation timers during lifecycle cleanup and hot reloads.
    const navDisposers = new Set();

    // Navigation retry bounds.
    const NAV_SETTLE_MS = 20000;
    const NAV_MISSING_GRACE_MS = 8000;
    const NAV_RETRY_MS = 250;

    // Distinguish unavailable, incomplete, and complete tree responses. Reported
    // failure signals always take precedence over a positive completeness flag.
