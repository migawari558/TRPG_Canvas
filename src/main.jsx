import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import PlotWindow from './plot/PlotWindow.jsx';
import { Capacitor } from '@capacitor/core';
import MobileApp from './mobile/MobileApp.jsx';
import './style.css';
import './layout.css';
const mobile = Capacitor.getPlatform() === 'android' || import.meta.env.MODE === 'mobile';
const plotWindow = !!window.canvas?.plot && new URLSearchParams(window.location.search).get('window') === 'plot';
createRoot(document.getElementById('root')).render(plotWindow ? <PlotWindow/> : mobile ? <MobileApp/> : <App />);

import './appearance.css';

import './desktop.css';
import './typing.css';
import './library.css';

import './mobile/mobile.css';
import './plot.css';
