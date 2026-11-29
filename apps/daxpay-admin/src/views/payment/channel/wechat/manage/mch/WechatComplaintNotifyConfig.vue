<script lang="ts" setup>
  import type { WechatComplaintNotifyConfig } from '#/api/payment/channel/wechat/complaint-notify.api';

  import { computed, ref } from 'vue';

  import { $t } from '@vben/locales';
  import { formatDateTime } from '@vben/utils';

  import { IconifyIcon } from '@vben-core/icons';

  import { WechatComplaintNotifyApi } from '#/api/payment/channel/wechat/complaint-notify.api';
  import { useMessage } from '#/hooks/useMessage';

  defineOptions({ name: 'WechatComplaintNotifyConfig' });

  const { message } = useMessage();

  const visible = ref(false);
  const loading = ref(false);
  const saving = ref(false);
  // 商户号(接口按通道商户号查询, 保留入参与工作台调用签名一致)
  const mchNo = ref('');
  const channelMchNo = ref('');
  // 投诉回调配置(null 表示加载中或加载失败)
  const config = ref<null | WechatComplaintNotifyConfig>(null);

  /** 开关是否禁用: 平台未开启或后端地址不满足 HTTPS 时无法向微信注册 */
  const switchDisabled = computed(() => !config.value?.globalEnabled || !config.value?.httpsReady);

  /** 是否加载失败(加载结束仍无配置) */
  const loadFailed = computed(() => !loading.value && config.value === null);

  /** 注册状态标签颜色(success=绿 failed=红 未注册=默认) */
  const registerStatusColor = computed(() => {
    if (config.value?.registerStatus === 'success') {
      return 'green';
    }
    if (config.value?.registerStatus === 'failed') {
      return 'red';
    }
    return 'default';
  });

  /** 注册状态展示文案 */
  const registerStatusText = computed(() => {
    if (config.value?.registerStatus === 'success') {
      return $t('common.success');
    }
    if (config.value?.registerStatus === 'failed') {
      return $t('common.failed');
    }
    return '-';
  });

  /** 打开抽屉(由通道商户工作台卡片点击调用) */
  function open(no: string, mchChannelNo: string) {
    mchNo.value = no;
    channelMchNo.value = mchChannelNo;
    config.value = null;
    visible.value = true;
    loadData();
  }

  /** 加载投诉回调配置 */
  async function loadData() {
    loading.value = true;
    try {
      const { data } = await WechatComplaintNotifyApi.get(channelMchNo.value);
      config.value = data ?? null;
    } catch {
      config.value = null;
    } finally {
      loading.value = false;
    }
  }

  /** 提取后端错误提示(业务错误在顶层 msg, HTTP 错误在 response.data.msg) */
  function resolveErrorMessage(error: any): string {
    return error?.data?.msg || error?.response?.data?.msg || '';
  }

  /** 切换商户开关 / 重新注册(重新注册复用开启动作, 强制向微信重试) */
  async function handleToggle(enabled: boolean) {
    saving.value = true;
    try {
      await WechatComplaintNotifyApi.toggle({ channelMchNo: channelMchNo.value, enabled });
      // 国际化：操作成功
      message.success($t('common.operationSuccess'));
    } catch (error: any) {
      // 开启失败时后端 msg 为微信侧注册失败的具体原因, 原样展示给运营
      message.error(resolveErrorMessage(error) || $t('common.operationFailed'));
    } finally {
      saving.value = false;
      // 成功与失败都回读真实状态, 避免开关停留在乐观切换后的假状态
      await loadData();
    }
  }

  defineExpose({ open });
</script>

<template>
  <a-drawer
    v-model:open="visible"
    :title="$t('payment.channel.wechatManage.complaintNotifyTitle')"
    :default-size="640"
    :styles="{ footer: { textAlign: 'right' } }"
    destroy-on-hidden
  >
    <a-spin :spinning="loading">
      <!-- 加载失败提示 -->
      <div v-if="loadFailed" class="alert-block">
        <a-alert type="error" show-icon :message="$t('payment.channel.wechatManage.complaintNotifyLoadFailed')" />
      </div>

      <template v-else-if="config">
        <!-- 平台全局开关未开启 -->
        <div v-if="!config.globalEnabled" class="alert-block">
          <a-alert
            type="warning"
            show-icon
            :message="$t('payment.channel.wechatManage.complaintNotifyGlobalDisabled')"
          />
        </div>

        <!-- 后端地址未配置或不是 HTTPS, 微信拒绝注册 -->
        <div v-if="!config.httpsReady" class="alert-block">
          <a-alert
            type="warning"
            show-icon
            :message="$t('payment.channel.wechatManage.complaintNotifyHttpsRequired')"
          />
        </div>

        <!-- 开关行: 标题 + 说明 + 商户开关 -->
        <div class="switch-row">
          <div class="switch-main">
            <div class="switch-title">{{ $t('payment.channel.wechatManage.complaintNotifySwitch') }}</div>
            <div class="switch-desc">{{ $t('payment.channel.wechatManage.complaintNotifySwitchDesc') }}</div>
          </div>
          <a-switch
            :checked="config.enabled === true"
            :disabled="switchDisabled"
            :loading="saving"
            @change="(checked: boolean) => handleToggle(checked)"
          />
        </div>

        <!-- 状态信息 -->
        <div class="status-section">
          <a-descriptions bordered :column="1" size="small">
            <!-- 商户开关 -->
            <a-descriptions-item :label="$t('payment.channel.wechatManage.complaintNotifyEnabled')">
              <a-tag :color="config.enabled ? 'green' : 'default'">
                {{ config.enabled ? $t('common.enable') : $t('common.disable') }}
              </a-tag>
            </a-descriptions-item>
            <!-- 平台侧回调地址 -->
            <a-descriptions-item :label="$t('payment.channel.wechatManage.complaintNotifyPlatformUrl')">
              <span class="url-text">{{ config.notifyUrl || '-' }}</span>
            </a-descriptions-item>
            <!-- 通道侧已注册地址 -->
            <a-descriptions-item :label="$t('payment.channel.wechatManage.complaintNotifyChannelUrl')">
              <span class="url-text">{{ config.channelRegisteredUrl || '-' }}</span>
            </a-descriptions-item>
            <!-- 注册状态 -->
            <a-descriptions-item :label="$t('payment.channel.wechatManage.complaintNotifyRegisterStatus')">
              <a-tag :color="registerStatusColor">{{ registerStatusText }}</a-tag>
            </a-descriptions-item>
            <!-- 最近注册时间 -->
            <a-descriptions-item :label="$t('payment.channel.wechatManage.complaintNotifyLastRegisterTime')">
              {{ formatDateTime(config.lastRegisterTime) || '-' }}
            </a-descriptions-item>
            <!-- 失败原因 -->
            <a-descriptions-item
              v-if="config.lastError"
              :label="$t('payment.channel.wechatManage.complaintNotifyLastError')"
            >
              <span class="last-error">{{ config.lastError }}</span>
            </a-descriptions-item>
          </a-descriptions>
        </div>

        <!-- 风险提示: 一个微信商户号只能配置一个回调地址 -->
        <div class="risk-tip">
          <IconifyIcon icon="ant-design:warning-outlined" class="risk-tip__icon" />
          <span>{{ $t('payment.channel.wechatManage.complaintNotifyRiskTip') }}</span>
        </div>
      </template>
    </a-spin>

    <template #footer>
      <a-space>
        <a-button @click="visible = false">{{ $t('common.close') }}</a-button>
        <a-button
          type="primary"
          :loading="saving"
          :disabled="switchDisabled || !config?.enabled"
          @click="handleToggle(true)"
        >
          {{ $t('payment.channel.wechatManage.complaintNotifyReregister') }}
        </a-button>
      </a-space>
    </template>
  </a-drawer>
</template>

<style scoped>
  /* 提示条之间的间距(antd 组件自身 margin 为 0, 用容器控制) */
  .alert-block {
    margin-bottom: 16px;
  }

  /* 开关行: 左侧标题说明, 右侧开关 */
  .switch-row {
    display: flex;
    gap: 16px;
    align-items: flex-start;
    justify-content: space-between;
    padding: 16px;
    margin-bottom: 16px;
    background: hsl(var(--muted) / 60%);
    border-radius: 8px;
  }

  .switch-main {
    flex: 1;
    min-width: 0;
  }

  .switch-title {
    font-size: 14px;
    font-weight: 600;
    color: hsl(var(--foreground));
  }

  .switch-desc {
    margin-top: 4px;
    font-size: 12px;
    line-height: 1.6;
    color: hsl(var(--muted-foreground));
  }

  .status-section {
    margin-bottom: 16px;
  }

  /* 长地址折行展示, 避免撑破描述列 */
  .url-text {
    word-break: break-all;
  }

  /* 失败原因红字 */
  .last-error {
    color: hsl(var(--destructive));
    word-break: break-all;
  }

  /* 风险提示: 弱化警示底色 + 图标 */
  .risk-tip {
    display: flex;
    gap: 8px;
    align-items: flex-start;
    padding: 12px;
    font-size: 12px;
    line-height: 1.6;
    color: hsl(var(--muted-foreground));
    background: hsl(var(--muted) / 60%);
    border-radius: 6px;
  }

  .risk-tip__icon {
    flex-shrink: 0;
    margin-top: 2px;
    color: hsl(var(--warning));
  }
</style>
