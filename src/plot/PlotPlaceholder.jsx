import React from 'react';
import { ExternalLink } from 'lucide-react';

export default function PlotPlaceholder({ onFocus, onBringBack }) {
  return <div className="plot-placeholder">
    <ExternalLink size={28} aria-hidden="true"/>
    <p role="status">プロットは別ウィンドウで開いています</p>
    <div>
      <button className="primary-button" onClick={onFocus}>ウィンドウを前面に</button>
      <button className="secondary-button" onClick={onBringBack}>ここに戻す</button>
    </div>
  </div>;
}
