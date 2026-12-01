import { ref, watch } from 'vue';

/** 待定位的同步轮次: 工作台同步后跳投诉子页时写入, 目标页打开抽屉后清除(不进 URL, 避免页签 key 变化重建页面) */
const pending = ref<{ channelMchNo: string; taskId: string }>();

/** 标记待定位轮次(按通道商户号区分归属, 主页面用空串) */
export function setPendingComplaintSyncTask(channelMchNo: string, taskId: string) {
  pending.value = { channelMchNo, taskId };
}

/**
 * 页面侧: 与本页作用域匹配的待定位轮次到达时打开同步记录并清除标记
 *
 * 同一路由的多个页签实例都在监听, 用通道商户号区分归属; 命中后立即清除, 其它实例不会再响应。
 */
export function useComplaintSyncFocus(scopeKey: () => string, open: (taskId: string) => void) {
  watch(
    pending,
    (task) => {
      if (!task || task.channelMchNo !== scopeKey()) {
        return;
      }
      pending.value = undefined;
      open(task.taskId);
    },
    { immediate: true },
  );
}
