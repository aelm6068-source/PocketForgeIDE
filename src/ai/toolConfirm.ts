// src/ai/toolConfirm.ts
// نافذة موافقة المستخدم على استدعاء أداة (Alert عادي علشان يكون ثابت). الإغلاق من غير اختيار = رفض.
// أمر الطرفية بيظهر كامل، وأدوات الموصلات بتظهر كل معاملاتها (عنوان وتعليق مثلًا) علشان المستخدم يشوف بالظبط إيه الي هيتنفّذ.
import { Alert } from 'react-native';
import { translate } from '../i18n/translate';
import type { ToolSpec } from './toolRegistry';
import type { ToolCall } from './toolTypes';

const MAX_COMMAND = 800;
const MAX_VALUE = 300;
const MAX_TOTAL = 1200;

const clip = (t: string, max: number): string => (t.length > max ? t.slice(0, max) + '…' : t);

export function describeCall(call: ToolCall): string {
  if (call.name === 'run_command' && typeof call.args.command === 'string') return clip(call.args.command, MAX_COMMAND);
  const lines = Object.entries(call.args).map(([k, v]) => `${k}: ${clip(typeof v === 'string' ? v : JSON.stringify(v), MAX_VALUE)}`);
  return clip(lines.join('\n'), MAX_TOTAL);
}

export function confirmToolCall(_spec: ToolSpec, call: ToolCall): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    const arg = describeCall(call);
    Alert.alert(
      translate('tool_confirm_title'),
      `${call.name}${arg ? `\n${arg}` : ''}`,
      [
        { text: translate('tool_confirm_no'), style: 'cancel', onPress: () => resolve(false) },
        { text: translate('tool_confirm_yes'), onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}
