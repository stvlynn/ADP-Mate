import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { ChatMessage } from './ClientChat';
import { computeTokenMetrics, type TokenData } from './TokensBoardBrief';
import eventHub from '../../../manage/utils/EventHub';

interface MessageDetailsSidebarProps {
  selectedMessage?: ChatMessage | null;
  className?: string;
}

const MessageDetailsSidebar: React.FC<MessageDetailsSidebarProps> = ({ selectedMessage, className = '' }) => {
  const componentIdRef = useRef(`message-details-${Date.now()}`);
  const selectedRecordRef = useRef<string | null>(selectedMessage?.record_id || null);
  const [liveTokenData, setLiveTokenData] = useState<(TokenData & { record_id?: string }) | undefined>(
    selectedMessage?.tokens_msg as (TokenData & { record_id?: string }) | undefined
  );
  const [isTokenPulsing, setIsTokenPulsing] = useState(false);

  useEffect(() => {
    selectedRecordRef.current = selectedMessage?.record_id || null;
    setLiveTokenData(selectedMessage?.tokens_msg as (TokenData & { record_id?: string }) | undefined);
  }, [selectedMessage?.record_id, selectedMessage?.tokens_msg]);

  useEffect(() => {
    const componentId = componentIdRef.current;
    eventHub.registerComponent(componentId);

    const handleTokenStateChange = (payload: TokenData & { record_id?: string }) => {
      const currentRecord = selectedRecordRef.current;
      if (!currentRecord || !payload || payload.record_id !== currentRecord) return;
      setLiveTokenData(payload);
    };

    eventHub.addComponentListener(componentId, 'token_state_change', handleTokenStateChange);

    return () => {
      eventHub.offComponentEvents(componentId);
    };
  }, []);

  const tokenDataSource = liveTokenData || selectedMessage?.tokens_msg;
  const tokenMetrics = useMemo(() => computeTokenMetrics(tokenDataSource), [tokenDataSource]);
  const runtimeProcedures = tokenMetrics.procedures;

  const hasThoughtProcess = Boolean(
    (selectedMessage?.agent_thought?.procedures ?? liveTokenData?.procedures)?.length
  );
  const thoughtSteps = selectedMessage?.agent_thought?.procedures ?? liveTokenData?.procedures ?? [];

  // Define the type for procedure items
  interface ThoughtProcedure {
    title?: string;
    status?: string;
    display_content?: string;
    debugging?: {
      content?: string;
    };
    content?: string;
    summary?: string;
  }

  const statusLabel = useMemo(() => {
    if (tokenMetrics.primaryStatus && tokenMetrics.primaryStatus.length > 0) {
      return tokenMetrics.primaryStatus;
    }
    if (selectedMessage?.status) return selectedMessage.status;
    if (selectedMessage?.is_loading || selectedMessage?.loading_message) return 'Running';
    if (selectedMessage?.is_final === false) return 'In Progress';
    return 'Completed';
  }, [selectedMessage, tokenMetrics.primaryStatus]);

  const shouldShowTokens = tokenMetrics.hasAnyCount;
  const pulseMetricsRef = useRef({
    total: tokenMetrics.total,
    input: tokenMetrics.input,
    output: tokenMetrics.output
  });

  useEffect(() => {
    const prev = pulseMetricsRef.current;
    const changed =
      tokenMetrics.total !== prev.total ||
      tokenMetrics.input !== prev.input ||
      tokenMetrics.output !== prev.output;

    pulseMetricsRef.current = {
      total: tokenMetrics.total,
      input: tokenMetrics.input,
      output: tokenMetrics.output
    };

    if (!changed) return;

    setIsTokenPulsing(true);
    const timer = setTimeout(() => setIsTokenPulsing(false), 360);
    return () => clearTimeout(timer);
  }, [tokenMetrics.total, tokenMetrics.input, tokenMetrics.output]);

  const pulseClass = isTokenPulsing ? ' token-value-pulse' : '';

  return (
    <div className={`message-details-sidebar ${className}`}>
      <div className="sidebar-header">
        <h2>Message Details</h2>
      </div>

      <div className="sidebar-content">
        {selectedMessage ? (
          <>
            {hasThoughtProcess && (
              <div className="sidebar-section">
                <h3 className="section-title">Thought Process</h3>
                <div className="thought-status animate-typing">
                  {thoughtSteps.map((proc: ThoughtProcedure, idx: number) => (
                    <div key={idx} className="thought-step">
                      {proc.title && <div className="thought-step-title">{proc.title}</div>}
                      <div className="thought-step-content">
                        {proc.display_content || proc.debugging?.content || proc.content || proc.summary || 'Processing...'}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="sidebar-section">
              <h3 className="section-title">Run Status</h3>
              {runtimeProcedures.length > 0 ? (
                <div className="runtime-detail-list">
                  {runtimeProcedures.map((proc: ThoughtProcedure, idx: number) => (
                    <div key={idx} className="procedure-item">
                      <div className="procedure-title">{proc.title || proc.status || `Step ${idx + 1}`}</div>
                      <div className="procedure-content">
                        {proc.display_content || proc.debugging?.content || proc.content || proc.summary || ''}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="status-value">{statusLabel}</div>
              )}
            </div>

            {shouldShowTokens && (
              <>
                <div className="sidebar-section">
                  <h3 className="section-title">Total Tokens</h3>
                  <div className={`token-value${pulseClass}`}>{tokenMetrics.total}</div>
                </div>

                <div className="sidebar-section token-grid">
                  <div>
                    <p className="section-title">Input Tokens</p>
                    <div className={`token-value token-value-small${pulseClass}`}>{tokenMetrics.input}</div>
                  </div>
                  <div className="token-divider" aria-hidden />
                  <div>
                    <p className="section-title">Output Tokens</p>
                    <div className={`token-value token-value-small${pulseClass}`}>{tokenMetrics.output}</div>
                  </div>
                </div>
              </>
            )}
          </>
        ) : (
          <div className="sidebar-empty">
            <p>Select a message to view details</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default MessageDetailsSidebar;
