import React, { memo } from 'react';

/** Static, document-scrolling decoration: no full-screen animated paint layers. */
export const PlayfulBackground = memo(function PlayfulBackground() {
  return <div className="playful-background" aria-hidden="true" />;
});
