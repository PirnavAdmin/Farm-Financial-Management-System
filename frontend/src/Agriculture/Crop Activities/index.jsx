import React from 'react';
import Crops from '../../Masters/Crops/Crops';
import '../agricultureModules.css';

export default function CropActivitiesPage({ onNavigate }) {
  return (
    <div className="agriculture-screen agri-crop-activities">
      <Crops initialTab="activities" onNavigate={onNavigate} />
    </div>
  );
}
