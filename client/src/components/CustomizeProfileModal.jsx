import React, { useState, useEffect } from 'react';
import { Check, X } from 'lucide-react';
import { useGame } from '../context/GameContext.jsx';
import { SkribblAvatarCustomizer } from './SkribblAvatarCustomizer.jsx';
import { useDialog } from './useDialog.js';
import { sounds } from '../services/soundEffects.js';
import { AVATARS, SKRIBBL_COLORS } from '@shared/constants/gameConstants.js';
import './profile-customizer.css';

export function CustomizeProfileModal({ isOpen, onClose }) {
  const { name, avatarIndex, avatarColor, updateProfile } = useGame();
  const [inputName, setInputName] = useState(name);
  const [currentAvatarIdx, setCurrentAvatarIdx] = useState(avatarIndex);
  const [currentColor, setCurrentColor] = useState(avatarColor);

  useDialog(isOpen, onClose, 'profile-dialog');
  useEffect(() => {
    if (isOpen) {
      setInputName(name);
      setCurrentAvatarIdx(avatarIndex);
      setCurrentColor(avatarColor);
    }
  }, [isOpen, name, avatarIndex, avatarColor]);
  if (!isOpen) return null;

  const handleRandomize = () => {
    sounds.playPop();
    setCurrentAvatarIdx(Math.floor(Math.random() * AVATARS.length));
    setCurrentColor(SKRIBBL_COLORS[Math.floor(Math.random() * SKRIBBL_COLORS.length)]);
  };
  const handleSave = (event) => {
    event.preventDefault();
    sounds.playPop();
    updateProfile(inputName.trim() || 'Player', currentAvatarIdx, currentColor);
    onClose();
  };

  return (
    <div id="profile-dialog" tabIndex={-1} className="profile-dialog"
      role="dialog" aria-modal="true" aria-labelledby="customize-profile-title"
      aria-describedby="customize-profile-description">
      <form className="profile-dialog__panel" onSubmit={handleSave}>
        <header className="profile-dialog__header">
          <div>
            <h2 id="customize-profile-title">Your player profile</h2>
            <p id="customize-profile-description">Pick a character, color and nickname.</p>
          </div>
          <button type="button" onClick={onClose} data-dialog-initial
            className="profile-dialog__close" aria-label="Close profile customization">
            <X size={22} aria-hidden="true" />
          </button>
        </header>
        <div className="profile-dialog__body">
          <SkribblAvatarCustomizer avatarIndex={currentAvatarIdx} avatarColor={currentColor}
            onChangeAvatar={setCurrentAvatarIdx} onChangeColor={setCurrentColor}
            onRandomize={handleRandomize} />
          <div className="profile-dialog__nickname">
            <label htmlFor="customize-nickname">Nickname</label>
            <input id="customize-nickname" type="text" value={inputName}
              onChange={(event) => setInputName(event.target.value)} maxLength={16}
              autoComplete="nickname" enterKeyHint="done"
              placeholder="Enter nickname" aria-describedby="customize-nickname-hint" />
            <p id="customize-nickname-hint">Up to 16 characters. Shown to other players.</p>
          </div>
        </div>
        <footer className="profile-dialog__footer">
          <button type="button" className="profile-dialog__cancel" onClick={onClose}>Cancel</button>
          <button type="submit" className="skribbl-btn-green profile-dialog__save">
            <Check size={20} aria-hidden="true" /> Save profile
          </button>
        </footer>
      </form>
    </div>
  );
}
