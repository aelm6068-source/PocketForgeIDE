// src/i18n/translations.ts
// بيجمع كل ملفات الترجمة المنفصلة (كل شاشة بملفها الخاص) في قاموس واحد نهائي
// تستخدمه LanguageContext.tsx. الملف ده مش المفروض نضيف عليه نصوص مباشرة -
// أي نص جديد يتضاف في ملف الشاشة بتاعته، وهيتجمع هنا تلقائيًا بمجرد ما نستورده
export type Language = 'ar' | 'en';

import { common } from './common';
import { projectsScreen } from './projectsScreen';
import { filesScreen } from './filesScreen';
import { settingsScreen } from './settingsScreen';
import { appDrawer } from './appDrawer';
import { runSandbox } from './runSandbox';
import { editor } from './editor';
import { preview } from './preview';
import { daytona } from './daytona';
import { terminal } from './terminal';
import { terminalText } from './terminalText';
import { terminalNode } from './terminalNode';
import { github } from './github';
import { githubPublish } from './githubPublish';
import { githubSync } from './githubSync';
import { githubPull } from './githubPull';
import { githubImport } from './githubImport';
import { zipImport } from './zipImport';
import { deploy } from './deploy';
import { ai } from './ai';
import { keyGuide } from './keyGuide';
import { toolPerms } from './toolPerms';
import { aiSlots } from './aiSlots';
import { aiPlan } from './aiPlan';
import { aiTools } from './aiTools';
import { icons } from './icons';
import { aiAgent } from './aiAgent';
import { libs } from './libs';
import { connectors } from './connectors';
import { mcp } from './mcp';
import { remote } from './remote';
import { docs } from './docs';

export const translations = {
 ar: {
    ...common.ar,
    ...projectsScreen.ar,
    ...filesScreen.ar,
    ...settingsScreen.ar,
    ...appDrawer.ar,
    ...runSandbox.ar,
    ...editor.ar,
    ...preview.ar,
    ...daytona.ar,
    ...terminal.ar,
    ...terminalText.ar,
    ...terminalNode.ar,
    ...github.ar,
    ...githubPublish.ar,
    ...githubSync.ar, 
    ...githubPull.ar,
    ...githubImport.ar,
    ...zipImport.ar,
    ...deploy.ar,
    ...ai.ar,
    ...keyGuide.ar,
    ...toolPerms.ar,
    ...aiSlots.ar,
    ...aiPlan.ar,
    ...aiTools.ar,
    ...icons.ar,
    ...aiAgent.ar,
    ...libs.ar,
    ...connectors.ar,
    ...mcp.ar,
    ...remote.ar,
    ...docs.ar,
  },
  en: {
    ...common.en,
    ...projectsScreen.en,
    ...filesScreen.en,
    ...settingsScreen.en,
    ...appDrawer.en,
    ...runSandbox.en,
    ...editor.en,
    ...preview.en,
    ...daytona.en,
    ...terminal.en,
    ...terminalText.en,
    ...terminalNode.en,
    ...github.en,
    ...githubPublish.en,
    ...githubSync.en,
    ...githubPull.en,
    ...githubImport.en,
    ...zipImport.en,
    ...deploy.en,
    ...ai.en,
    ...keyGuide.en,
    ...toolPerms.en,
    ...aiSlots.en,
    ...aiPlan.en,
    ...aiTools.en,
    ...icons.en,
    ...aiAgent.en,
    ...libs.en,
    ...connectors.en,
    ...mcp.en,
    ...remote.en,
    ...docs.en,
  }, 
} as const;

export type TranslationKey = keyof typeof translations['ar'];
