<script lang="ts" setup>
  import type { NotifyNoticeBrief } from '#/api/system/notify/user.api';

  import { ref, watch } from 'vue';
  import { useRouter } from 'vue-router';

  import { NoticeDetailContent } from '@daxpay/ui-biz/components/notice';
  import { sanitizeHtml } from '@daxpay/ui-biz/utils/sanitize-html';
  import { MdPreview } from 'md-editor-v3';

  import { NotifyUserApi } from '#/api/system/notify/user.api';

  import 'md-editor-v3/lib/style.css';
  import 'md-editor-v3/lib/preview.css';

  /** 查看目标(通知类型 + 主键) */
  interface NotifyDetailTarget {
    /** 主键 */
    id: string;
    /** 通知类型(notice公告/message个人消息) */
    type: string;
  }

  /** 组件属性: open 弹窗开关, target 查看目标, detailTitle 请求期间的标题兜底 */
  interface Props {
    /** 列表已知标题, 详情返回前即时展示(避免打开瞬间标题空白) */
    detailTitle?: string;
    open: boolean;
    target: NotifyDetailTarget | null;
  }

  const props = withDefaults(defineProps<Props>(), {
    detailTitle: '',
  });

  const emit = defineEmits<{ 'update:open': [value: boolean] }>();

  const router = useRouter();

  // 详情数据与加载状态
  const detail = ref<NotifyNoticeBrief>();
  const loading = ref(false);

  /**
   * 请求完整正文(独立详情接口, 不复用列表摘要数据)
   */
  async function fetchDetail(target: NotifyDetailTarget) {
    // 先清旧数据, 避免请求期间闪现上一次内容
    detail.value = undefined;
    loading.value = true;
    try {
      const { data } = await NotifyUserApi.detail(target.type, target.id);
      detail.value = data;
    } finally {
      loading.value = false;
    }
  }

  // 打开时拉取详情
  watch(
    () => props.open,
    (val) => {
      if (val && props.target) {
        fetchDetail(props.target);
      }
    },
    { immediate: true },
  );

  /**
   * 去处理: 按消息携带的链接显式跳转(站内路由直接推入, 外部链接新标签页打开)
   */
  function handleGoLink() {
    const link = detail.value?.link;
    if (!link) {
      return;
    }
    // 先关弹窗再跳转, 避免遮罩挡住目标页面
    emit('update:open', false);
    if (link.startsWith('http://') || link.startsWith('https://')) {
      window.open(link, '_blank');
    } else {
      // 站内路由路径, link 自带 query 深链
      router.push(link);
    }
  }
</script>

<template>
  <a-modal
    :open="open"
    :title="detail?.title || detailTitle"
    :footer="null"
    width="720"
    :mask-closable="false"
    @cancel="emit('update:open', false)"
  >
    <a-spin :spinning="loading">
      <NoticeDetailContent
        v-if="detail"
        :type="detail.type"
        :severity="detail.severity"
        :level="detail.level"
        :is-top="detail.isTop"
        :create-time="detail.createTime"
        :show-action="!!detail.link"
        @action="handleGoLink"
      >
        <!-- 公告/消息正文: 后端已转义渲染为 htmlContent, 直接渲染; 历史空值回退前端 Markdown 渲染 -->
        <!-- eslint-disable-next-line vue/no-v-html -->
        <div v-if="detail.htmlContent" class="md-editor-preview" v-html="detail.htmlContent" />
        <MdPreview v-else :model-value="detail.message ?? ''" :sanitize="sanitizeHtml" />
      </NoticeDetailContent>
      <!-- 加载占位: 与内容保底高度一致, 避免加载完成时弹窗高度跳变 -->
      <div v-else class="notify-placeholder"></div>
    </a-spin>
  </a-modal>
</template>

<style scoped>
  /* 加载占位 */
  .notify-placeholder {
    min-height: 220px;
  }
</style>
