import type { RootManifest } from './schemas';

export type ProgressStep =
  | 'EXTRACTING_STYLES'
  | 'EXTRACTING_VARIABLES'
  | 'EXTRACTING_COMPONENTS'
  | 'BUILDING_SCHEMA'
  | 'RENDERING_FIGMA_PAGE'
  | 'EXPORTING_FILES';

// Which sections to include in the generated Figma spec. The three core
// sections default on; the rest default off. `exportDataJson` additionally
// downloads the raw manifest as JSON.
export interface GenerationOptions {
  includeAnatomy?: boolean;
  includeProps?: boolean;
  includeAccessibility?: boolean;
  includeFoundations?: boolean;
  includeModes?: boolean;
  includeHealth?: boolean;
  includeResize?: boolean;
  includeRedlines?: boolean;
  exportDataJson?: boolean;
  // Theme the spec's accent colors from the file's own color tokens instead of
  // the built-in brand palette.
  themeFromDesignSystem?: boolean;
}

export interface GenerationResult {
  manifest: RootManifest;
  exports: {
    figmaPageId?: string;
    json?: string;
  };
}

export type ThemeMode = 'light' | 'dark' | 'system';

export type PluginToUiMessage =
  | { type: 'THEME'; theme: ThemeMode }
  | { type: 'SELECTION_CHANGED'; count: number; selectedNames?: string[] }
  | { type: 'PROGRESS'; step: ProgressStep; index: number; total: number; percent: number }
  | { type: 'COMPLETE'; result: GenerationResult; selectedNames?: string[] }
  | { type: 'ERROR'; message: string };

export type UiToPluginMessage =
  | { type: 'SET_THEME'; theme: ThemeMode }
  | { type: 'GENERATE'; options: GenerationOptions }
  | { type: 'NAVIGATE_TO_PAGE'; pageId: string }
  | { type: 'CANCEL' }
  | { type: 'READY' };
