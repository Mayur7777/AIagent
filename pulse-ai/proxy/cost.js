'use strict';

const PRICING = {
  openai: {
    'gpt-4o':        { input: 0.0025,   output: 0.01    },
    'gpt-4o-mini':   { input: 0.00015,  output: 0.0006  },
    'gpt-4-turbo':   { input: 0.01,     output: 0.03    },
    'gpt-4':         { input: 0.03,     output: 0.06    },
    'gpt-3.5-turbo': { input: 0.0005,   output: 0.0015  },
    'o1':            { input: 0.015,    output: 0.06    },
    'o1-mini':       { input: 0.003,    output: 0.012   },
    'default':       { input: 0.0025,   output: 0.01    },
  },
  anthropic: {
    'claude-opus-4-6':   { input: 0.015,   output: 0.075   },
    'claude-sonnet-4-6': { input: 0.003,   output: 0.015   },
    'claude-haiku-4-5':  { input: 0.00025, output: 0.00125 },
    'claude-3-5-sonnet': { input: 0.003,   output: 0.015   },
    'claude-3-5-haiku':  { input: 0.0008,  output: 0.004   },
    'default':           { input: 0.003,   output: 0.015   },
  },
  google: {
    'gemini-1.5-pro':   { input: 0.00125,  output: 0.005  },
    'gemini-1.5-flash': { input: 0.000075, output: 0.0003 },
    'gemini-2.0-flash': { input: 0.0001,   output: 0.0004 },
    'default':          { input: 0.00125,  output: 0.005  },
  },
  azure: {
    'gpt-4o':  { input: 0.0025, output: 0.01 },
    'default': { input: 0.0025, output: 0.01 },
  },
};

function calculateCost(provider, model, inputTokens, outputTokens) {
  const providerPricing = PRICING[provider];
  if (!providerPricing) return 0;

  const modelPricing = providerPricing[model] || providerPricing['default'];
  if (!modelPricing) return 0;

  const cost = (inputTokens / 1000) * modelPricing.input +
               (outputTokens / 1000) * modelPricing.output;

  return Math.round(cost * 1000000) / 1000000;
}

function estimateTokens(text) {
  if (!text || typeof text !== 'string') return 0;
  return Math.ceil(text.length / 4);
}

module.exports = { calculateCost, estimateTokens, PRICING };
