import React from 'react';

interface CommonHeaderProps {
  title?: string;
  subtitle?: string;
  isSidebarOpen?: boolean;
  onToggleSidebar?: () => void;
}

const CommonHeader: React.FC<CommonHeaderProps> = ({
  title = 'Chatbot',
  subtitle = '',
  isSidebarOpen = true,
  onToggleSidebar
}) => {
  return (
    <div className="common-header-new">
      <div className="header-left">
        <div className="header-logo">
          <i className="ri-chat-3-line"></i>
        </div>
        <div>
          <h1 className="header-title">{title}</h1>
          {subtitle && <p className="header-subtitle">{subtitle}</p>}
        </div>
      </div>
      <div className="header-right">
        <button 
          className="header-menu-btn" 
          onClick={onToggleSidebar}
          aria-label={isSidebarOpen ? "Hide sidebar" : "Show sidebar"}
        >
          <i className={isSidebarOpen ? "ri-menu-fold-2-fill" : "ri-menu-unfold-2-fill"}></i>
        </button>
        <div className="header-avatar">
          <i className="ri-user-3-fill"></i>
        </div>
      </div>
    </div>
  );
};

export default CommonHeader;
