import React from 'react';
import Machinery from '../../Masters/Machinery/index.jsx';
import '../agricultureModules.css';

export default function MachineryUsagePage({ initialTab = 'hub', onNavigate, isAgricultureModule = true }) {
  const machinery = <Machinery initialTab={initialTab} onNavigate={onNavigate} />;

  return isAgricultureModule
    ? <div className="agriculture-screen agri-machinery-usage">{machinery}</div>
    : machinery;
}

export { Machinery };
