/**
 * sdd-tdd-bridge plugin for OpenCode / CodeFree-O / CodeFree Space
 *
 * Registers skills and a primary agent via the config hook.
 *
 * The 6 skills form the OpenSpec-Superpowers bridge pipeline:
 *   bridge-explore-skill → bridge-proposal-skill
 *   → bridge-load-context-skill → bridge-planning-skill
 *   → bridge-spec-compliance-check-skill (per Task)
 *   → bridge-dual-verify-skill (final)
 *
 * Main Agent (agents/bridge_agent.md) orchestrates stage routing;
 * deterministic checks (checks/) validate OpenSpec artifact format;
 * Git Hooks (hooks/) enforce commit message format.
 * The agent invokes ready before archive; this plugin cannot intercept other archive entry points.
 */

import path from 'path';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const SddTddBridgePlugin = async () => {
  const skillsDir = path.resolve(__dirname, '../../skills');
  const agent = await fs.readFile(path.resolve(__dirname, '../../agents/bridge_agent.md'), 'utf8');
  const contract = await fs.readFile(path.join(skillsDir, 'bridge-load-context-skill/references/workflow.md'), 'utf8');
  const runtimeContext = '\n\nBridge checker from the currently loaded plugin (JSON-encoded absolute path): ' + JSON.stringify(path.resolve(__dirname, '../../checks/bridge.mjs')) + '\nUse this checker for every stage; pass the target project absolute root as --repo. Run runtime preflight before format/spec-fingerprint. Hook installation is optional and separate.\n';
  const prompt = agent.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '') + '\n\n' + contract + runtimeContext;

  return {
    config: async (config) => {
      config.skills = config.skills || {};
      config.skills.paths = config.skills.paths || [];
      if (!config.skills.paths.includes(skillsDir)) {
        config.skills.paths.push(skillsDir);
      }
      config.agent = config.agent || {};
      const legacy = config.agent.bridge_agent;
      const current = config.agent["SDD-TDD 工作流"];
      config.agent["SDD-TDD 工作流"] = {
        description: 'OpenSpec-Superpowers bridge orchestrator',
        mode: 'primary',
        prompt,
        options: {
          // CodeFree-O 读取当前 agent 的 options.srdWorkerRecommendations 渲染建议提示输入内容：
          // preset_commands 显示为输入框建议提示（新会话时），scenario_recommendations.scene_guides 为场景建议。
          // 宿主在发送 LLM 请求前剥离该配置，不会进入模型上下文。
          srdWorkerRecommendations: {
            preset_commands: '查看当前变更的 Bridge 状态：说明所处阶段（探索/提案/加载上下文/规划/实现/双重验证）和下一步；无活跃变更时先给出 OpenSpec 接入指引',
            scenario_recommendations: {
              scene_guides: [
                { scene_name: '探索需求', instruction: '按 bridge-explore 梳理原始想法，形成明确的变更需求和选项' },
                { scene_name: '提案变更', instruction: '按 bridge-proposal 完成 OpenSpec 变更提案，核验产物格式与语义' },
                { scene_name: '实施任务', instruction: '恢复已完成规划的任务：逐项实现并执行 Bridge 规范审查' },
                { scene_name: '双重验证', instruction: '全部任务完成后执行 bridge-dual-verify：OpenSpec verify 与 Superpowers verification 双重验证并准备归档' }
              ]
            }
          }
        },
        ...legacy,
        ...current
      };
      delete config.agent.bridge_agent;
    }
  };
};

export default SddTddBridgePlugin;
