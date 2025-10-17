import React from 'react';
import logger from '../../../utils/logger';

export interface TokenData {
  total_tokens?: number | string;
  input_tokens?: number | string;
  output_tokens?: number | string;
  procedures?: any[];
  // Possible alternative shapes from backend
  totalTokens?: number | string;
  inputTokens?: number | string;
  outputTokens?: number | string;
  prompt_tokens?: number | string;
  completion_tokens?: number | string;
  // Some backends may use *_count naming
  token_count?: number | string;
  input_count?: number | string;
  output_count?: number | string;
  usage?: {
    total_tokens?: number | string;
    input_tokens?: number | string;
    output_tokens?: number | string;
    totalTokens?: number | string;
    prompt_tokens?: number | string;
    completion_tokens?: number | string;
    token_count?: number | string;
    input_count?: number | string;
    output_count?: number | string;
  };
}

const coalesceNumber = (...vals: Array<number | string | undefined | null>) => {
  for (const v of vals) {
    if (v === undefined || v === null) continue;
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    if (typeof v === 'string') {
      const n = Number(v);
      if (Number.isFinite(n)) return n;
    }
  }
  return undefined;
};

const proceduresSummary = (procedures: any[]) =>
  procedures.reduce(
    (acc, p) => {
      const pInput = coalesceNumber(
        (p && (p.input_count ?? p.input_tokens ?? p.prompt_tokens ?? (p.input && p.input.tokens))) as any
      ) || 0;
      const pOutput = coalesceNumber(
        (p && (p.output_count ?? p.output_tokens ?? p.completion_tokens ?? (p.output && p.output.tokens))) as any
      ) || 0;
      const pTotal = coalesceNumber(
        (p && (p.count ?? p.token_count ?? p.total_tokens)) as any,
        pInput + pOutput
      ) || 0;
      acc.input += Number(pInput);
      acc.output += Number(pOutput);
      acc.total += Number(pTotal);
      return acc;
    },
    { input: 0, output: 0, total: 0 }
  );

export interface TokenMetrics {
  total: number;
  input: number;
  output: number;
  hasAnyCount: boolean;
  procedures: any[];
  primaryStatus?: string;
}

export const computeTokenMetrics = (tokensData?: TokenData): TokenMetrics => {
  if (!tokensData) {
    return { total: 0, input: 0, output: 0, hasAnyCount: false, procedures: [], primaryStatus: undefined };
  }

  const usage = tokensData.usage || {};
  const inputObj: any = (usage as any).input || (usage as any).prompt || undefined;
  const outputObj: any = (usage as any).output || (usage as any).completion || undefined;
  const procedures: any[] = Array.isArray(tokensData.procedures) ? tokensData.procedures : [];
  const procSums = proceduresSummary(procedures);

  const total_tokens = coalesceNumber(
    // 1) Prefer aggregated procedures total if any
    procedures.length > 0 ? procSums.total : undefined,
    tokensData.total_tokens,
    usage.total_tokens,
    tokensData.totalTokens,
    usage.totalTokens,
    // *_count aliases
    (coalesceNumber(tokensData.token_count, usage.token_count)),
    ((coalesceNumber(tokensData.input_tokens, usage.input_tokens, tokensData.prompt_tokens, usage.prompt_tokens, tokensData.inputTokens) || 0)
      + (coalesceNumber(tokensData.output_tokens, usage.output_tokens, tokensData.completion_tokens, usage.completion_tokens, tokensData.outputTokens) || 0))
  ) || 0;

  const input_tokens = coalesceNumber(
    // 1) Prefer aggregated procedures input if any
    procedures.length > 0 ? procSums.input : undefined,
    tokensData.input_tokens,
    usage.input_tokens,
    tokensData.prompt_tokens,
    usage.prompt_tokens,
    tokensData.inputTokens,
    // *_count alias
    tokensData.input_count,
    usage.input_count,
    // request/response aliases
    (tokensData as any).request_tokens,
    (usage as any).request_tokens,
    // nested objects
    inputObj && inputObj.tokens
  ) || 0;

  const output_tokens = coalesceNumber(
    // 1) Prefer aggregated procedures output if any
    procedures.length > 0 ? procSums.output : undefined,
    tokensData.output_tokens,
    usage.output_tokens,
    tokensData.completion_tokens,
    usage.completion_tokens,
    tokensData.outputTokens,
    // *_count alias
    tokensData.output_count,
    usage.output_count,
    // request/response aliases
    (tokensData as any).response_tokens,
    (usage as any).response_tokens,
    // nested objects
    outputObj && outputObj.tokens
  ) || 0;

  const hasProcedureCounts = procedures.some(p =>
    coalesceNumber(
      (p && (p.count ?? p.token_count ?? p.total_tokens)) as any,
      (p && (p.input_count ?? p.input_tokens ?? p.prompt_tokens)) as any,
      (p && (p.output_count ?? p.output_tokens ?? p.completion_tokens)) as any
    ) !== undefined
  );

  const hasAnyCount = Boolean(
    coalesceNumber(
      tokensData.total_tokens, usage.total_tokens, tokensData.totalTokens, usage.totalTokens, tokensData.token_count, usage.token_count,
      tokensData.input_tokens, usage.input_tokens, tokensData.prompt_tokens, usage.prompt_tokens, tokensData.inputTokens, tokensData.input_count, usage.input_count,
      tokensData.output_tokens, usage.output_tokens, tokensData.completion_tokens, usage.completion_tokens, tokensData.outputTokens, tokensData.output_count, usage.output_count
    )
  ) || hasProcedureCounts;

  const primaryProcedure = procedures.find(p => p && (p.title || p.status || p.summary));
  const statusCandidates: Array<string | undefined> = [
    (tokensData as any).status,
    (tokensData as any).state,
    (tokensData as any).summary,
    primaryProcedure?.status,
    primaryProcedure?.title,
    primaryProcedure?.summary
  ];
  const primaryStatus = statusCandidates.find(v => typeof v === 'string' && v.trim().length > 0)?.trim();

  return {
    total: Number(total_tokens),
    input: Number(input_tokens),
    output: Number(output_tokens),
    hasAnyCount,
    procedures,
    primaryStatus
  };
};

interface TokensBoardBriefProps {
  tokensData?: TokenData;
}

const TokensBoardBrief: React.FC<TokensBoardBriefProps> = ({ tokensData }) => {
  if (!tokensData) return null;

  const metrics = computeTokenMetrics(tokensData);

  try {
    // Debug current tokensData and computed values
    logger.debug('[TokensBoardBrief] metrics computed', {
      total: metrics.total,
      input: metrics.input,
      output: metrics.output
    });
  } catch (e) {
    logger.debug('[TokensBoardBrief] metrics computed (non-serializable input)', {
      total: metrics.total,
      input: metrics.input,
      output: metrics.output
    });
  }

  return (
    <div className="tokens-display">
      {/* Procedures block (align with Vue tokens-board-brif.vue) */}
      {Array.isArray(metrics.procedures) && metrics.procedures.length > 0 && (
        <div className="procedures-section">
          <div className="procedures-title">运行状态:</div>
          {metrics.procedures.map((ele: any, idx: number) => (
            <div className="procedure-item" key={idx}>
              <div className="procedure-title">{ele.title}</div>
              <div className="procedure-content">{ele.content || ele.display_content}</div>
            </div>
          ))}
        </div>
      )}

      {/* Token counts: only render if backend provided any count field to avoid showing hardcoded zeros */}
      {metrics.hasAnyCount && (
        <div className="tokens-grid">
          <div className="token-item">
            <div className="token-label">总Token</div>
            <div className="token-value">{metrics.total}</div>
          </div>
          <div className="token-item">
            <div className="token-label">输入</div>
            <div className="token-value">{metrics.input}</div>
          </div>
          <div className="token-item">
            <div className="token-label">输出</div>
            <div className="token-value">{metrics.output}</div>
          </div>
        </div>
      )}
    </div>
  );
}
;

export default TokensBoardBrief;
