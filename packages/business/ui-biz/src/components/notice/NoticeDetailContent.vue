<script lang="ts" setup>
  import { computed } from 'vue';

  import { $t } from '@vben/locales';
  import { formatDateTime } from '@vben/utils';

  /**
   * 公告/通知阅读态公共内容
   *
   * 统一 Web 端用户弹窗与运营管理预览的「元信息 + 分隔线 + 正文」布局。
   * 正文用默认插槽传入（用户弹窗传 MdPreview，管理预览可传 MdPreview 或其他），
   * 避免 ui-biz 引入 md-editor 依赖；操作按钮仅在 showAction 时渲染。
   */
  interface Props {
    /** 动作按钮文案(为空时取 i18n 默认文案) */
    actionText?: string;
    /** 创建时间(允许空值, 兼容各端实体字段) */
    createTime?: null | string;
    /** 是否置顶(公告专用) */
    isTop?: boolean;
    /** 个人消息级别(important/normal, 与公告 severity 同为重要度来源) */
    level?: string;
    /** 内容区最小高度(px), 短文保底; 0 表示不限制 */
    minHeight?: number;
    /** 正文区是否内部限高滚动(弹窗用 true; 抽屉内用 false, 由抽屉整体滚动) */
    scrollable?: boolean;
    /** 公告重要程度(important/normal) */
    severity?: string;
    /** 是否展示动作按钮 */
    showAction?: boolean;
    /** 是否展示元信息与分隔线(管理端已有 descriptions 时可关闭) */
    showMeta?: boolean;
    /** 通知类型(notice公告/message个人消息) */
    type?: string;
  }

  const props = withDefaults(defineProps<Props>(), {
    type: 'notice',
    severity: '',
    level: '',
    isTop: false,
    createTime: '',
    minHeight: 220,
    showMeta: true,
    scrollable: true,
    showAction: false,
    actionText: '',
  });

  const emit = defineEmits<{
    /** 点击动作按钮 */
    action: [];
  }>();

  // 是否重要(公告用 severity, 个人消息用 level)
  const isImportant = computed(() => props.severity === 'important' || props.level === 'important');

  const detailStyle = computed(() => (props.showMeta ? { minHeight: `${props.minHeight}px` } : {}));

  /**
   * 类型文案
   */
  function typeText() {
    return props.type === 'message' ? $t('system.notify.messageType') : $t('system.notify.noticeType');
  }
</script>

<template>
  <div class="notice-detail" :style="detailStyle">
    <!-- 元信息区: 类型/重要程度/置顶/创建时间 -->
    <div v-if="showMeta" class="notice-meta">
      <!-- 类型 -->
      <a-tag :color="type === 'message' ? 'blue' : 'green'" class="!m-0">{{ typeText() }}</a-tag>
      <!-- 重要程度: 重要才上标签, 普通降为纯文字, 避免默认态堆叠标签 -->
      <a-tag v-if="isImportant" color="red" class="!m-0">{{ $t('system.notify.severityImportant') }}</a-tag>
      <span v-else-if="type === 'notice'" class="text-muted-foreground text-xs">{{
        $t('system.notify.severityNormal')
      }}</span>
      <!-- 置顶 -->
      <a-tag v-if="isTop" color="gold" class="!m-0">{{ $t('system.notify.isTop') }}</a-tag>
      <!-- 创建时间 -->
      <span class="notice-time">{{ formatDateTime(createTime) || '-' }}</span>
    </div>
    <!-- 正文区: 文章式排版, 长文限高滚动; 管理端仅正文模式不设限高, 由抽屉滚动 -->
    <div
      class="notice-body"
      :class="{ 'notice-body--article-only': !showMeta, 'notice-body--flow': showMeta && !scrollable }"
    >
      <slot></slot>
    </div>
    <!-- 动作区: 仅消息携带跳转链接时展示 -->
    <div v-if="showAction" class="notice-action">
      <a-button type="primary" @click="emit('action')">{{ actionText || $t('system.notify.actionProcess') }}</a-button>
    </div>
  </div>
</template>

<style scoped>
  /* 详情内容: 高度随内容自适应, 短文由 min-height 保底 */
  .notice-detail {
    display: flex;
    flex-direction: column;
  }

  /* 元信息横排标签流 */
  .notice-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
  }

  .notice-time {
    margin-left: auto;
    font-size: 12px;
    color: hsl(var(--muted-foreground));
    font-variant-numeric: tabular-nums;
  }

  /* 正文区: 顶部细分隔线替代灰底容器, 内容直接铺在容器底色上 */
  .notice-body {
    max-height: calc(70vh - 180px);
    padding-top: 14px;
    margin-top: 14px;
    overflow-y: auto;
    font-size: 14.5px;
    line-height: 1.9;
    border-top: 1px solid hsl(var(--border));
  }

  /* 仅正文模式(管理端 descriptions 下方): 无分隔线/限高, 由外层容器滚动 */
  .notice-body--article-only {
    max-height: none;
    padding-top: 0;
    margin-top: 0;
    overflow: visible;
    border-top: 0;
  }

  /* 管理预览(抽屉): 保留分隔线/间距, 但不在正文区内部再套一层滚动 */
  .notice-body--flow {
    max-height: none;
    overflow: visible;
  }

  /* 滚动条美化: 纤细半透明风格, 与工作台卡片一致 */
  .notice-body::-webkit-scrollbar {
    width: 4px;
  }

  .notice-body::-webkit-scrollbar-thumb {
    background-color: hsl(var(--border));
    border-radius: 2px;
  }

  .notice-body::-webkit-scrollbar-track {
    background: transparent;
  }

  /* 动作按钮区: 右对齐 */
  .notice-action {
    display: flex;
    justify-content: flex-end;
    margin-top: 16px;
  }
</style>
