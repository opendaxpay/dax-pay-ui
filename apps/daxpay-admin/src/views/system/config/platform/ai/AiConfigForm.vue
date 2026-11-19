<script lang="ts" setup>
  import { computed, onMounted, ref } from 'vue';

  import { $t } from '@vben/locales';

  import { IconifyIcon } from '@vben-core/icons';

  import { type AiConfig, AiConfigApi } from '#/api/system/ai-config.api';
  import { useMessage } from '#/hooks/useMessage';
  import { useAiStore } from '#/store/ai';

  const { confirm, message } = useMessage();
  const aiStore = useAiStore();

  // 默认模型
  const DEFAULT_MODEL = 'glm-4.7';
  // 默认采样温度
  const DEFAULT_TEMPERATURE = 0.7;
  // 默认请求超时(毫秒)
  const DEFAULT_TIMEOUT_MS = 60_000;
  // 默认失败重试次数
  const DEFAULT_MAX_RETRIES = 2;

  const formRef = ref();
  const loading = ref(false);
  const saving = ref(false);
  // 连通性测试中
  const checking = ref(false);
  // 是否处于编辑状态
  const isEditing = ref(false);
  // 已保存的 API Key 掩码值(仅用于提示, 不回填输入框, 避免掩码被当作真实密钥保存)
  const maskedApiKey = ref('');
  // 表单数据
  const formState = ref<AiConfig>({
    enabled: true,
    baseUrl: '',
    apiKey: '',
    model: DEFAULT_MODEL,
    temperature: DEFAULT_TEMPERATURE,
    topP: undefined,
    maxTokens: undefined,
    frequencyPenalty: undefined,
    presencePenalty: undefined,
    timeoutMs: DEFAULT_TIMEOUT_MS,
    maxRetries: DEFAULT_MAX_RETRIES,
    reasoningEffort: '',
    extraBody: '',
    showReasoning: false,
  });

  // 表单校验规则
  const formRules = {
    // 服务端点
    baseUrl: [
      { required: true, message: $t('system.platform.ai.inputBaseUrl') },
      {
        validator: (_rule: any, value: string) => {
          // 服务端点须带 http(s) 协议前缀, 否则后端无法正常发起请求
          if (value && !/^https?:\/\//.test(value.trim())) {
            return Promise.reject(new Error($t('system.platform.ai.baseUrlSchemeInvalid')));
          }
          return Promise.resolve();
        },
      },
    ],
    // API 密钥: 从未保存过时必填, 已保存过时留空表示保持原值
    apiKey: [
      {
        validator: (_rule: any, value: string) => {
          if (!value && !maskedApiKey.value) {
            return Promise.reject(new Error($t('system.platform.ai.inputApiKey')));
          }
          return Promise.resolve();
        },
      },
    ],
    // 模型名称
    model: [{ required: true, message: $t('system.platform.ai.inputModel') }],
    // 额外请求参数: 留空放行, 填写时必须为 JSON 对象(数组/标量拒绝)
    extraBody: [
      {
        validator: (_rule: any, value: string) => {
          if (!value || !value.trim()) {
            return Promise.resolve();
          }
          try {
            const parsed = JSON.parse(value);
            if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
              return Promise.reject(new Error($t('system.platform.ai.extraBodyInvalid')));
            }
            return Promise.resolve();
          } catch {
            return Promise.reject(new Error($t('system.platform.ai.extraBodyInvalid')));
          }
        },
      },
    ],
  };

  // API Key 输入框占位: 已保存密钥时提示留空保持不变
  const apiKeyPlaceholder = computed(() =>
    maskedApiKey.value ? $t('system.platform.ai.apiKeyKeepPlaceholder') : $t('system.platform.ai.inputApiKey'),
  );

  // 测试连接按钮文案(响应式, 随语言切换更新)
  const checkText = computed(() => $t('system.platform.ai.check'));

  // 推理强度选项(空值=不下发, 由模型默认)
  const reasoningEffortOptions = computed(() => [
    { label: $t('system.platform.ai.reasoningEffortDefault'), value: '' },
    { label: $t('system.platform.ai.reasoningEffortMinimal'), value: 'minimal' },
    { label: $t('system.platform.ai.reasoningEffortLow'), value: 'low' },
    { label: $t('system.platform.ai.reasoningEffortMedium'), value: 'medium' },
    { label: $t('system.platform.ai.reasoningEffortHigh'), value: 'high' },
  ]);

  onMounted(() => {
    loadConfig();
  });

  /**
   * 加载 AI 配置
   */
  async function loadConfig() {
    loading.value = true;
    try {
      const { data } = await AiConfigApi.get();
      maskedApiKey.value = data?.apiKey ?? '';
      formState.value = {
        // 总开关为空(存量配置)按启用处理, 与后端口径一致
        enabled: data?.enabled !== false,
        baseUrl: data?.baseUrl ?? '',
        // 密钥掩码值不回填输入框, 只展示在提示文案中
        apiKey: '',
        model: data?.model || DEFAULT_MODEL,
        temperature: data?.temperature ?? DEFAULT_TEMPERATURE,
        topP: data?.topP ?? undefined,
        maxTokens: data?.maxTokens ?? undefined,
        frequencyPenalty: data?.frequencyPenalty ?? undefined,
        presencePenalty: data?.presencePenalty ?? undefined,
        timeoutMs: data?.timeoutMs ?? DEFAULT_TIMEOUT_MS,
        maxRetries: data?.maxRetries ?? DEFAULT_MAX_RETRIES,
        reasoningEffort: data?.reasoningEffort ?? '',
        extraBody: data?.extraBody ?? '',
        showReasoning: data?.showReasoning ?? false,
      };
    } finally {
      loading.value = false;
    }
  }

  /**
   * 进入编辑模式
   */
  function handleEdit() {
    isEditing.value = true;
    formRef.value?.clearValidate();
  }

  /**
   * 取消编辑，重新加载数据
   */
  function handleCancel() {
    confirm({
      title: $t('common.confirm'),
      content: $t('common.confirmCancelContent'),
      okText: $t('common.okText'),
      cancelText: $t('common.cancelText'),
      onOk: async () => {
        isEditing.value = false;
        await loadConfig();
        formRef.value?.clearValidate();
      },
    });
  }

  /**
   * 组装提交数据(密钥留空表示保持原值, 空参数表示不下发/恢复默认)
   */
  function buildPayload(): AiConfig {
    return {
      enabled: formState.value.enabled ?? true,
      baseUrl: (formState.value.baseUrl ?? '').trim(),
      apiKey: (formState.value.apiKey ?? '').trim(),
      model: (formState.value.model ?? '').trim(),
      temperature: formState.value.temperature ?? DEFAULT_TEMPERATURE,
      topP: formState.value.topP ?? undefined,
      maxTokens: formState.value.maxTokens ?? undefined,
      frequencyPenalty: formState.value.frequencyPenalty ?? undefined,
      presencePenalty: formState.value.presencePenalty ?? undefined,
      timeoutMs: formState.value.timeoutMs ?? DEFAULT_TIMEOUT_MS,
      maxRetries: formState.value.maxRetries ?? DEFAULT_MAX_RETRIES,
      reasoningEffort: formState.value.reasoningEffort || '',
      extraBody: (formState.value.extraBody ?? '').trim(),
      showReasoning: formState.value.showReasoning ?? false,
    };
  }

  /**
   * 保存配置
   */
  function handleSave() {
    formRef.value
      ?.validate()
      .then(() => {
        confirm({
          cancelText: $t('common.cancelText'),
          content: $t('system.platform.ai.confirmSaveContent'),
          okText: $t('common.okText'),
          onOk: async () => {
            saving.value = true;
            try {
              await AiConfigApi.update(buildPayload());
              // 开关/配置可能变化, 同步刷新布局层入口显隐
              aiStore.loadStatus();
              message.success($t('common.saveSuccess'));
              isEditing.value = false;
              // 重新加载以获取最新数据(密钥重新以掩码形式回显)
              await loadConfig();
            } finally {
              saving.value = false;
            }
          },
          title: $t('common.confirm'),
        });
      })
      .catch(() => {});
  }

  /**
   * 测试 AI 服务连通性
   *
   * 使用表单当前值发起探测, 密钥留空时后端用已保存密钥合并探测。
   */
  async function handleCheck() {
    checking.value = true;
    try {
      const { data } = await AiConfigApi.check(buildPayload());
      if (data?.success) {
        // 成功提示附带响应耗时
        const latency = data.latency == null ? '' : ` (${data.latency}ms)`;
        message.success(`${data.message || $t('system.platform.ai.checkSuccess')}${latency}`);
      } else {
        message.error(data?.message || $t('system.platform.ai.checkFailed'));
      }
    } finally {
      checking.value = false;
    }
  }

  // 供外壳 PageShell 常驻 header 渲染编辑与测试连接操作(标题/描述由外壳 tabs 数据提供)
  defineExpose({
    isEditing,
    saving,
    // 测试连接: 编辑/只读均可, 常驻 header 操作区
    checking,
    checkText,
    handleCheck,
    handleEdit,
    handleCancel,
    handleSave,
  });
</script>

<template>
  <a-spin :spinning="loading" class="w-full">
    <a-form ref="formRef" :model="formState" :rules="formRules" layout="vertical" class="module-form">
      <div class="config-section">
        <!-- 国际化：基础配置 -->
        <div class="config-section__title">{{ $t('system.platform.ai.section.basic') }}</div>

        <!-- 总开关: 关闭后入口隐藏且对话/会话接口停用, 仅配置保留不受影响 -->
        <div class="config-item">
          <div class="config-item__main">
            <div class="config-item__label">{{ $t('system.platform.ai.enabled') }}</div>
            <div class="config-item__desc">{{ $t('system.platform.ai.enabledDesc') }}</div>
          </div>
          <a-switch v-model:checked="formState.enabled" :disabled="!isEditing" />
        </div>

        <div class="config-grid">
          <a-form-item name="baseUrl">
            <div class="config-item config-item--block">
              <div class="config-item__main">
                <!-- 服务端点 -->
                <div class="config-item__label">
                  {{ $t('system.platform.ai.baseUrl') }}
                  <!-- 悬浮提示: 兼容接口地址说明 -->
                  <a-tooltip :title="$t('system.platform.ai.baseUrlDesc')">
                    <IconifyIcon
                      icon="ant-design:question-circle-outlined"
                      class="ml-1 cursor-help text-muted-foreground"
                    />
                  </a-tooltip>
                </div>
                <!-- 国际化：服务端点说明 -->
                <div class="config-item__desc">{{ $t('system.platform.ai.baseUrlDesc') }}</div>
              </div>
              <!-- 国际化：请输入服务端点 -->
              <a-input
                v-model:value="formState.baseUrl"
                :disabled="!isEditing"
                :placeholder="$t('system.platform.ai.inputBaseUrl')"
              />
            </div>
          </a-form-item>

          <a-form-item name="model">
            <div class="config-item config-item--block">
              <div class="config-item__main">
                <!-- 模型名称 -->
                <div class="config-item__label">{{ $t('system.platform.ai.model') }}</div>
                <!-- 国际化：模型名称说明 -->
                <div class="config-item__desc">{{ $t('system.platform.ai.modelDesc') }}</div>
              </div>
              <!-- 国际化：请输入模型名称 -->
              <a-input
                v-model:value="formState.model"
                :disabled="!isEditing"
                :placeholder="$t('system.platform.ai.inputModel')"
              />
            </div>
          </a-form-item>
        </div>

        <div class="config-grid">
          <a-form-item name="apiKey">
            <div class="config-item config-item--block">
              <div class="config-item__main">
                <!-- API 密钥 -->
                <div class="config-item__label">{{ $t('system.platform.ai.apiKey') }}</div>
                <!-- 国际化：API 密钥说明 -->
                <div class="config-item__desc">{{ $t('system.platform.ai.apiKeyDesc') }}</div>
                <!-- 已保存的密钥掩码(仅展示, 不回填输入框) -->
                <div v-if="maskedApiKey" class="config-item__desc">
                  {{ $t('system.platform.ai.apiKeySaved', { key: maskedApiKey }) }}
                </div>
              </div>
              <!-- 国际化：API 密钥占位(已保存时提示留空保持原值) -->
              <a-input-password
                v-model:value="formState.apiKey"
                :disabled="!isEditing"
                :placeholder="apiKeyPlaceholder"
              />
            </div>
          </a-form-item>

          <a-form-item name="temperature">
            <div class="config-item config-item--block">
              <div class="config-item__main">
                <!-- 采样温度 -->
                <div class="config-item__label">
                  {{ $t('system.platform.ai.temperature') }}
                  <!-- 悬浮提示: 温度取值与默认值说明 -->
                  <a-tooltip :title="$t('system.platform.ai.temperatureDesc')">
                    <IconifyIcon
                      icon="ant-design:question-circle-outlined"
                      class="ml-1 cursor-help text-muted-foreground"
                    />
                  </a-tooltip>
                </div>
                <!-- 国际化：温度说明 -->
                <div class="config-item__desc">{{ $t('system.platform.ai.temperatureDesc') }}</div>
              </div>
              <div class="number-field">
                <!-- 国际化：留空默认 0.7 -->
                <a-input-number
                  v-model:value="formState.temperature"
                  :disabled="!isEditing"
                  :placeholder="$t('system.platform.ai.inputTemperature')"
                  :min="0"
                  :max="2"
                  :precision="1"
                  :step="0.1"
                  style="width: 180px"
                />
              </div>
            </div>
          </a-form-item>
        </div>
      </div>

      <!-- 生成参数: 留空一律不下发, 由模型默认值决定 -->
      <div class="config-section">
        <div class="config-section__title">{{ $t('system.platform.ai.section.generation') }}</div>

        <div class="config-grid">
          <a-form-item name="topP">
            <div class="config-item config-item--block">
              <div class="config-item__main">
                <div class="config-item__label">{{ $t('system.platform.ai.topP') }}</div>
                <div class="config-item__desc">{{ $t('system.platform.ai.topPDesc') }}</div>
              </div>
              <div class="number-field">
                <a-input-number
                  v-model:value="formState.topP"
                  :disabled="!isEditing"
                  :placeholder="$t('system.platform.ai.inputTopP')"
                  :min="0"
                  :max="1"
                  :precision="2"
                  :step="0.1"
                  style="width: 180px"
                />
              </div>
            </div>
          </a-form-item>

          <a-form-item name="maxTokens">
            <div class="config-item config-item--block">
              <div class="config-item__main">
                <div class="config-item__label">{{ $t('system.platform.ai.maxTokens') }}</div>
                <div class="config-item__desc">{{ $t('system.platform.ai.maxTokensDesc') }}</div>
              </div>
              <div class="number-field">
                <a-input-number
                  v-model:value="formState.maxTokens"
                  :disabled="!isEditing"
                  :placeholder="$t('system.platform.ai.inputMaxTokens')"
                  :min="1"
                  :max="32768"
                  :precision="0"
                  :step="256"
                  style="width: 180px"
                />
              </div>
            </div>
          </a-form-item>
        </div>

        <div class="config-grid">
          <a-form-item name="frequencyPenalty">
            <div class="config-item config-item--block">
              <div class="config-item__main">
                <div class="config-item__label">{{ $t('system.platform.ai.frequencyPenalty') }}</div>
                <div class="config-item__desc">{{ $t('system.platform.ai.frequencyPenaltyDesc') }}</div>
              </div>
              <div class="number-field">
                <a-input-number
                  v-model:value="formState.frequencyPenalty"
                  :disabled="!isEditing"
                  :placeholder="$t('system.platform.ai.inputFrequencyPenalty')"
                  :min="-2"
                  :max="2"
                  :precision="2"
                  :step="0.1"
                  style="width: 180px"
                />
              </div>
            </div>
          </a-form-item>

          <a-form-item name="presencePenalty">
            <div class="config-item config-item--block">
              <div class="config-item__main">
                <div class="config-item__label">{{ $t('system.platform.ai.presencePenalty') }}</div>
                <div class="config-item__desc">{{ $t('system.platform.ai.presencePenaltyDesc') }}</div>
              </div>
              <div class="number-field">
                <a-input-number
                  v-model:value="formState.presencePenalty"
                  :disabled="!isEditing"
                  :placeholder="$t('system.platform.ai.inputPresencePenalty')"
                  :min="-2"
                  :max="2"
                  :precision="2"
                  :step="0.1"
                  style="width: 180px"
                />
              </div>
            </div>
          </a-form-item>
        </div>
      </div>

      <!-- 连接与重试: 影响请求可靠性 -->
      <div class="config-section">
        <div class="config-section__title">{{ $t('system.platform.ai.section.reliability') }}</div>

        <div class="config-grid">
          <a-form-item name="timeoutMs">
            <div class="config-item config-item--block">
              <div class="config-item__main">
                <div class="config-item__label">{{ $t('system.platform.ai.timeoutMs') }}</div>
                <div class="config-item__desc">{{ $t('system.platform.ai.timeoutMsDesc') }}</div>
              </div>
              <div class="number-field">
                <a-input-number
                  v-model:value="formState.timeoutMs"
                  :disabled="!isEditing"
                  :placeholder="$t('system.platform.ai.inputTimeoutMs')"
                  :min="5000"
                  :max="300000"
                  :precision="0"
                  :step="5000"
                  style="width: 180px"
                />
              </div>
            </div>
          </a-form-item>

          <a-form-item name="maxRetries">
            <div class="config-item config-item--block">
              <div class="config-item__main">
                <div class="config-item__label">{{ $t('system.platform.ai.maxRetries') }}</div>
                <div class="config-item__desc">{{ $t('system.platform.ai.maxRetriesDesc') }}</div>
              </div>
              <div class="number-field">
                <a-input-number
                  v-model:value="formState.maxRetries"
                  :disabled="!isEditing"
                  :placeholder="$t('system.platform.ai.inputMaxRetries')"
                  :min="0"
                  :max="5"
                  :precision="0"
                  :step="1"
                  style="width: 180px"
                />
              </div>
            </div>
          </a-form-item>
        </div>
      </div>

      <!-- 推理与思考: reasoningEffort 走 OpenAI 标准, 供应商私有参数走 extraBody -->
      <div class="config-section">
        <div class="config-section__title">{{ $t('system.platform.ai.section.reasoning') }}</div>

        <div class="config-grid">
          <a-form-item name="reasoningEffort">
            <div class="config-item config-item--block">
              <div class="config-item__main">
                <div class="config-item__label">{{ $t('system.platform.ai.reasoningEffort') }}</div>
                <div class="config-item__desc">{{ $t('system.platform.ai.reasoningEffortDesc') }}</div>
              </div>
              <a-select
                v-model:value="formState.reasoningEffort"
                :disabled="!isEditing"
                :options="reasoningEffortOptions"
                style="width: 180px"
              />
            </div>
          </a-form-item>

          <a-form-item name="showReasoning">
            <div class="config-item">
              <div class="config-item__main">
                <div class="config-item__label">{{ $t('system.platform.ai.showReasoning') }}</div>
                <div class="config-item__desc">{{ $t('system.platform.ai.showReasoningDesc') }}</div>
              </div>
              <a-switch v-model:checked="formState.showReasoning" :disabled="!isEditing" />
            </div>
          </a-form-item>
        </div>

        <a-form-item name="extraBody">
          <div class="config-item config-item--block">
            <div class="config-item__main">
              <div class="config-item__label">
                {{ $t('system.platform.ai.extraBody') }}
                <a-tooltip :title="$t('system.platform.ai.extraBodyDesc')">
                  <IconifyIcon
                    icon="ant-design:question-circle-outlined"
                    class="ml-1 cursor-help text-muted-foreground"
                  />
                </a-tooltip>
              </div>
              <div class="config-item__desc">{{ $t('system.platform.ai.extraBodyDesc') }}</div>
            </div>
            <a-textarea
              v-model:value="formState.extraBody"
              :disabled="!isEditing"
              :auto-size="{ minRows: 2, maxRows: 4 }"
              :placeholder="$t('system.platform.ai.inputExtraBody')"
            />
            <!-- 示例直接放在模板中(不放进 i18n, 避免花括号被 vue-i18n 当作插值占位符) -->
            <div class="config-item__desc">
              {{ $t('system.platform.ai.extraBodyExample') }}:
              <code>{"thinking":{"type":"enabled"}}</code>
            </div>
          </div>
        </a-form-item>
      </div>
    </a-form>
  </a-spin>
</template>
