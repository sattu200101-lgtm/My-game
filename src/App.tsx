/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHUD } from './components/GameHUD';
import { InventoryModal } from './components/InventoryModal';
import { MapModal } from './components/MapModal';
import {
  CreditsModal,
  EndingModal,
  GameOverModal,
  PauseModal,
  SettingsModal,
} from './components/Modals';
import { TitleScreen } from './components/TitleScreen';
import { audioEngine } from './game/audio';
import { JungleGameEngine } from './game/gameEngine';
import {
  DEFAULT_SETTINGS,
  EndingType,
  GameScreen,
  GameSettings,
  HudSnapshot,
  SaveSlotData,
  WeaponId,
} from './game/types';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<JungleGameEngine | null>(null);

  const [screen, setScreen] = useState<GameScreen>('TITLE');
  const [returnScreen, setReturnScreen] = useState<GameScreen>('TITLE');
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [settings, setSettings] = useState<GameSettings>(DEFAULT_SETTINGS);
  const [saveSlots, setSaveSlots] = useState<SaveSlotData[]>([]);
  const [gameOverReason, setGameOverReason] = useState('');
  const [endingInfo, setEndingInfo] = useState<{ type: EndingType; summary: string } | null>(null);

  const refreshSlots = useCallback(() => {
    if (engineRef.current) {
      setSaveSlots(engineRef.current.getSaveSlots());
    }
  }, []);

  useEffect(() => {
    if (!canvasMountRef.current) return;

    const engine = new JungleGameEngine(canvasMountRef.current, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onScreenChange: (nextScreen) => {
        setScreen(nextScreen);
        if (nextScreen === 'PAUSED' || nextScreen === 'TITLE') {
          setSaveSlots(engine.getSaveSlots());
        }
      },
      onGameOver: (reason) => {
        setGameOverReason(reason);
        setSaveSlots(engine.getSaveSlots());
      },
      onEnding: (type, summary) => {
        setEndingInfo({ type, summary });
      },
    });

    engineRef.current = engine;
    setSettings({ ...engine.getSettings() });
    setSaveSlots(engine.getSaveSlots());
    engine.emitHud();

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleNewGame = useCallback(() => {
    audioEngine.init();
    engineRef.current?.resetNewGameState(true);
  }, []);

  const handleContinue = useCallback(() => {
    audioEngine.init();
    const slots = engineRef.current?.getSaveSlots() || [];
    if (slots.length > 0) {
      engineRef.current?.loadFromSlot(slots[0].slotId);
    } else {
      engineRef.current?.resetNewGameState(true);
    }
  }, []);

  const handleLoadSlot = useCallback((slotId: string) => {
    audioEngine.init();
    engineRef.current?.loadFromSlot(slotId);
  }, []);

  const handleSaveSlot = useCallback(
    (slotId: string, label: string) => {
      engineRef.current?.saveToSlot(slotId, label);
      refreshSlots();
    },
    [refreshSlots],
  );

  const handleUpdateSettings = useCallback((next: GameSettings) => {
    setSettings(next);
    engineRef.current?.updateSettings(next);
  }, []);

  const handleToggleMute = useCallback(() => {
    if (!engineRef.current) return;
    const muted = engineRef.current.toggleMute();
    setSettings((prev) => ({ ...prev, muted }));
  }, []);

  const handleEquipWeapon = useCallback((id: WeaponId) => {
    engineRef.current?.equipWeapon(id);
  }, []);

  const openSettingsFrom = (from: GameScreen) => {
    setReturnScreen(from);
    setScreen('SETTINGS');
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#060908]">
      {/* Isolated WebGL Viewport Container */}
      <div ref={canvasMountRef} className="fixed inset-0 w-full h-full" />

      {/* Title Screen */}
      {screen === 'TITLE' && (
        <TitleScreen
          hasContinue={saveSlots.length > 0}
          saveSlots={saveSlots}
          muted={settings.muted}
          onNewGame={handleNewGame}
          onContinue={handleContinue}
          onLoadSlot={handleLoadSlot}
          onOpenSettings={() => openSettingsFrom('TITLE')}
          onOpenCredits={() => {
            setReturnScreen('TITLE');
            setScreen('CREDITS');
          }}
          onToggleMute={handleToggleMute}
        />
      )}

      {/* Low-Occlusion In-Game HUD */}
      {(screen === 'PLAYING' || screen === 'INVENTORY' || screen === 'MAP' || screen === 'PAUSED') && hud && (
        <GameHUD
          hud={hud}
          subtitlesEnabled={settings.subtitles}
          highContrast={settings.highContrastHud}
          muted={settings.muted}
          onToggleMute={handleToggleMute}
          onEquipWeapon={handleEquipWeapon}
        />
      )}

      {/* Inventory & Crafting Modal */}
      {screen === 'INVENTORY' && hud && (
        <InventoryModal
          hud={hud}
          onUseItem={(id) => engineRef.current?.useInventoryItem(id)}
          onCraft={(recId) => engineRef.current?.craftRecipe(recId)}
          onEquipWeapon={handleEquipWeapon}
          onUpgradeWeapon={(wId) => engineRef.current?.upgradeWeapon(wId)}
          onUnlockSkill={(skId) => engineRef.current?.unlockSkill(skId)}
          onClose={() => engineRef.current?.setScreen('PLAYING')}
        />
      )}

      {/* Interactive Fog-of-War World Map */}
      {screen === 'MAP' && hud && (
        <MapModal hud={hud} onClose={() => engineRef.current?.setScreen('PLAYING')} />
      )}

      {/* Pause Menu */}
      {screen === 'PAUSED' && (
        <PauseModal
          saveSlots={saveSlots}
          onResume={() => engineRef.current?.setScreen('PLAYING')}
          onSaveSlot={handleSaveSlot}
          onLoadSlot={handleLoadSlot}
          onOpenSettings={() => openSettingsFrom('PAUSED')}
          onReturnTitle={() => engineRef.current?.setScreen('TITLE')}
        />
      )}

      {/* Settings Modal */}
      {screen === 'SETTINGS' && (
        <SettingsModal
          settings={settings}
          onSave={handleUpdateSettings}
          onClose={() => {
            if (returnScreen === 'PAUSED') engineRef.current?.setScreen('PAUSED');
            else setScreen(returnScreen);
          }}
        />
      )}

      {/* Credits Modal */}
      {screen === 'CREDITS' && <CreditsModal onClose={() => setScreen('TITLE')} />}

      {/* Game Over Modal */}
      {screen === 'GAMEOVER' && (
        <GameOverModal
          reason={gameOverReason}
          hasAutosave={saveSlots.some((s) => s.slotId === 'auto')}
          onRetryAutosave={() => handleLoadSlot('auto')}
          onRestart={handleNewGame}
          onTitle={() => engineRef.current?.setScreen('TITLE')}
        />
      )}

      {/* Ending Modal */}
      {screen === 'ENDING' && endingInfo && (
        <EndingModal
          ending={endingInfo.type}
          summary={endingInfo.summary}
          onRestart={handleNewGame}
          onTitle={() => engineRef.current?.setScreen('TITLE')}
        />
      )}
    </div>
  );
}
