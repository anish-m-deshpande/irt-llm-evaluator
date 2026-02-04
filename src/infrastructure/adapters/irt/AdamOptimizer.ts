
export class AdamOptimizer {
  private m: Map<string, number> = new Map();
  private v: Map<string, number> = new Map();
  private t = 0;

  constructor(
    private lr = 0.001,
    private beta1 = 0.9,
    private beta2 = 0.999,
    private epsilon = 1e-8
  ) {}

  update(params: Map<string, number>, grads: Map<string, number>): Map<string, number> {
    this.t++;
    const newParams = new Map<string, number>();

    for (const key of params.keys()) {
      const param = params.get(key)!;
      const grad = grads.get(key) || 0;

      const m_prev = this.m.get(key) || 0;
      const v_prev = this.v.get(key) || 0;

      const m_t = this.beta1 * m_prev + (1 - this.beta1) * grad;
      const v_t = this.beta2 * v_prev + (1 - this.beta2) * grad ** 2;

      this.m.set(key, m_t);
      this.v.set(key, v_t);

      const m_hat = m_t / (1 - this.beta1 ** this.t);
      const v_hat = v_t / (1 - this.beta2 ** this.t);

      const new_param = param - (this.lr * m_hat) / (Math.sqrt(v_hat) + this.epsilon);
      newParams.set(key, new_param);
    }

    return newParams;
  }
}
