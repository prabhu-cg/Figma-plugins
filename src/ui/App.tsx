import React from 'react';
import ReactDOM from 'react-dom/client';
import type { GenerationOptions, PluginToUiMessage, UiToPluginMessage, ProgressStep } from '@/types/messages';
import type { GenerationResult } from '@/types/messages';
import { IdleScreen } from './components/IdleScreen';
import { EmptyStateScreen } from './components/EmptyStateScreen';
import { ErrorScreen } from './components/ErrorScreen';
import {
  containerStyle,
  headerStyle,
  headerTitleStyle,
  headerIntroStyle,
} from './styles';

const DEFAULT_OPTIONS: GenerationOptions = {
  includeAnatomy: true,
  includeProps: true,
  includeAccessibility: true,
  includeHealth: true,
  includeResize: false,
  includeRedlines: false,
  includeFoundations: false,
  includeModes: false,
  exportDataJson: false,
};

function handleResult(result: GenerationResult, selectedNames?: string[]) {
  const { exports: exp } = result;

  const baseFileName = selectedNames && selectedNames.length > 0 ? selectedNames[0] : 'design-system';

  // Download raw data JSON if requested
  if (exp.json) {
    triggerDownload(exp.json, `${baseFileName}.json`, 'application/json');
  }

  // Navigate to the generated Figma spec page
  if (exp.figmaPageId) {
    parent.postMessage({ pluginMessage: { type: 'NAVIGATE_TO_PAGE', pageId: exp.figmaPageId } }, '*');
  }
}

function triggerDownload(content: string, fileName: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, 100);
}

interface IdleState {
  phase: 'idle';
  selectionCount: number;
}

interface GeneratingState {
  phase: 'generating';
  selectionCount: number;
  step: ProgressStep;
  percent: number;
}

interface ErrorState {
  phase: 'error';
  message: string;
  selectionCount: number;
}

type AppState = IdleState | GeneratingState | ErrorState;

function App() {
  const [state, setState] = React.useState<AppState>({ phase: 'idle', selectionCount: 0 });
  const [options, setOptions] = React.useState<GenerationOptions>(DEFAULT_OPTIONS);
  const lastSelectionRef = React.useRef(0);
  const selectedNamesRef = React.useRef<string[]>([]);
  const cancelledRef = React.useRef(false);

  React.useEffect(() => {
    parent.postMessage({ pluginMessage: { type: 'READY' } }, '*');

    window.onmessage = (e: MessageEvent) => {
      const msg = e.data?.pluginMessage as PluginToUiMessage | undefined;
      if (!msg) return;

      switch (msg.type) {
        case 'SELECTION_CHANGED': {
          lastSelectionRef.current = msg.count;
          if (msg.selectedNames) {
            selectedNamesRef.current = msg.selectedNames;
          }
          setState((prev) => {
            if (prev.phase === 'idle' || prev.phase === 'generating') {
              return { ...prev, selectionCount: msg.count };
            }
            return prev;
          });
          break;
        }

        case 'PROGRESS': {
          if (cancelledRef.current) break;
          setState({
            phase: 'generating',
            selectionCount: lastSelectionRef.current,
            step: msg.step,
            percent: msg.percent,
          });
          break;
        }

        case 'COMPLETE': {
          if (cancelledRef.current) {
            cancelledRef.current = false;
            break;
          }
          if (msg.selectedNames) {
            selectedNamesRef.current = msg.selectedNames;
          }
          handleResult(msg.result, selectedNamesRef.current);
          setState({ phase: 'idle', selectionCount: lastSelectionRef.current });
          break;
        }

        case 'ERROR': {
          setState({ phase: 'error', message: msg.message, selectionCount: lastSelectionRef.current });
          break;
        }
      }
    };
  }, []);

  const sendMessage = (msg: UiToPluginMessage) => {
    parent.postMessage({ pluginMessage: msg }, '*');
  };

  const handleGenerate = () => {
    setState((prev) => ({
      phase: 'generating',
      selectionCount: prev.selectionCount,
      step: 'EXTRACTING_STYLES' as ProgressStep,
      percent: 0,
    }));
    sendMessage({ type: 'GENERATE', options });
  };

  const handleReset = () => {
    setState({ phase: 'idle', selectionCount: lastSelectionRef.current });
  };

  const handleCancel = () => {
    cancelledRef.current = true;
    sendMessage({ type: 'CANCEL' });
    setState({ phase: 'idle', selectionCount: lastSelectionRef.current });
  };

  const selectionCount = state.selectionCount;

  return (
    <div style={{
      ...containerStyle,
      display: 'flex',
      flexDirection: 'column',
      height: '100vh',
    }}>
      <header style={headerStyle}>
        <div style={{ flex: 1 }}>
          <div style={headerTitleStyle}>Docu<span style={{ color: '#C74504' }}>mint</span></div>
          <div style={headerIntroStyle}>Generate a spec page for the components you select in Figma</div>
        </div>
      </header>

      <div style={{
        flex: 1,
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        minHeight: 0,
      }}>
        {state.phase === 'idle' && selectionCount === 0 && <EmptyStateScreen />}

        {state.phase === 'idle' && selectionCount > 0 && (
          <IdleScreen
            selectionCount={selectionCount}
            options={options}
            onOptionsChange={setOptions}
            onGenerate={handleGenerate}
            isMinting={false}
          />
        )}

        {state.phase === 'generating' && (
          <IdleScreen
            selectionCount={state.selectionCount}
            options={options}
            onOptionsChange={setOptions}
            onGenerate={handleGenerate}
            isMinting={true}
            mintingStep={state.step}
            mintingPercent={state.percent}
            onCancel={handleCancel}
          />
        )}

        {state.phase === 'error' && (
          <ErrorScreen
            message={state.message}
            selectionCount={state.selectionCount}
            onRetry={handleReset}
          />
        )}
      </div>
    </div>
  );
}

const root = ReactDOM.createRoot(document.getElementById('root')!);
root.render(<App />);
