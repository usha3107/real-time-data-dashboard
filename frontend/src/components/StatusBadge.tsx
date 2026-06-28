import React from 'react';
import { CircuitState } from '../utils/CircuitBreaker';
import { ShieldCheck, ShieldAlert, AlertTriangle } from 'lucide-react';

interface StatusBadgeProps {
  state: CircuitState;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ state }) => {
  const getBadgeConfig = () => {
    switch (state) {
      case 'CLOSED':
        return {
          text: 'CLOSED (SYSTEM OK)',
          className: 'badge-closed',
          Icon: ShieldCheck,
        };
      case 'HALF_OPEN':
        return {
          text: 'HALF-OPEN (TESTING)',
          className: 'badge-half-open',
          Icon: AlertTriangle,
        };
      case 'OPEN':
        return {
          text: 'OPEN (FAST-FAILING)',
          className: 'badge-open',
          Icon: ShieldAlert,
        };
    }
  };

  const { text, className, Icon } = getBadgeConfig();

  return (
    <div className={`status-badge-container ${className}`}>
      <span className="status-badge-pulse" />
      <Icon className="status-badge-icon" size={16} />
      <span className="status-badge-text">{text}</span>
    </div>
  );
};
