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
    // Generation can't be interrupted mid-flight in a Figma plugin worker,
    // but we acknowledge the cancel so the UI can reset immediately.
    console.log('Plugin: generation cancelled by user');
  }

  if (msg.type === 'GENERATE') {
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
    if (page) figma.currentPage = page as PageNode;
  }
};
