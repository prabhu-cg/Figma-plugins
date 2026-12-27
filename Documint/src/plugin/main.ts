/// <reference types="@figma/plugin-typings" />

import { generateDocumentation } from './controller';
import type { UiToPluginMessage, PluginToUiMessage } from '@/types/messages';

figma.showUI(__html__, { width: 640, height: 500, themeColors: true });

function postSelection() {
  const selectedNames = figma.currentPage.selection
    .map((node: any) => node.name)
    .filter(Boolean);

  figma.ui.postMessage({
    type: 'SELECTION_CHANGED',
    count: figma.currentPage.selection.length,
    selectedNames,
  } as PluginToUiMessage);
}

figma.on('selectionchange', postSelection);

// Drawing can't be interrupted, so a cancelled run's spec is removed when it ends.
let cancelled = false;

figma.ui.onmessage = async (msg: UiToPluginMessage) => {
  if (msg.type === 'READY') {
    postSelection();
    const theme = await figma.clientStorage.getAsync('documint.theme');
    if (theme) figma.ui.postMessage({ type: 'THEME', theme } as PluginToUiMessage);
  }

  if (msg.type === 'SET_THEME') {
    await figma.clientStorage.setAsync('documint.theme', msg.theme);
  }

  if (msg.type === 'CANCEL') {
    cancelled = true;
  }

  if (msg.type === 'GENERATE') {
    cancelled = false;
    const page = figma.currentPage;
    const before = new Set(page.children.map((n) => n.id));
    try {
      const result = await generateDocumentation(
        figma.currentPage.selection,
        msg.options,
        (step, index, total) => {
          figma.ui.postMessage({
            type: 'PROGRESS',
            step,
            index,
            total,
            percent: Math.round((index / total) * 100),
          } as PluginToUiMessage);
        }
      );

      if (cancelled) {
        page.children.filter((n) => !before.has(n.id) && n.name.endsWith(' — Specs')).forEach((n) => n.remove());
      }

      const selectedNames = figma.currentPage.selection
        .map((node: any) => node.name)
        .filter(Boolean);

      figma.ui.postMessage({ type: 'COMPLETE', result, selectedNames } as PluginToUiMessage);
    } catch (err) {
      figma.ui.postMessage({
        type: 'ERROR',
        message: err instanceof Error ? err.message : 'Unknown error occurred',
      } as PluginToUiMessage);
    }
  }

  if (msg.type === 'NAVIGATE_TO_PAGE') {
    const page = figma.root.children.find((p: any) => p.id === msg.pageId);
    if (page) await figma.setCurrentPageAsync(page as PageNode);
  }
};
