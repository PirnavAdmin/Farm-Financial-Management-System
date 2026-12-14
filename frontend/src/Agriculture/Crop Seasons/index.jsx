import React from 'react';
import Crops from '../../Masters/Crops/Crops';
import '../agricultureModules.css';

export default function CropSeasonsPage({ onNavigate }) {
  return (
    <div className="agriculture-screen agri-crop-seasons">
      <Crops initialTab="seasons" onNavigate={onNavigate} />
    </div>
  );
}
