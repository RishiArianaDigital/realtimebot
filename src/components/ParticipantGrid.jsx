import React from 'react';
import ParticipantCard from './ParticipantCard';

const ParticipantGrid = ({ participants }) => {
  return (
    <div className="mb-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {participants.map((participant) => (
          <ParticipantCard key={participant.id} participant={participant} />
        ))}
      </div>
    </div>
  );
};

export default ParticipantGrid;