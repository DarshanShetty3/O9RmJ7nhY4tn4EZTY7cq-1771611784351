/**
 * ContentPipeline - A content production pipeline with stages, dependencies,
 * quality gates, and priority ordering.
 *
 * Implement all methods below according to the README specifications.
 */
class ContentPipeline {
  constructor() {
    // TODO: Initialize your data structures
    this.stages = [];              // ordered stage names
    this.stageMap = new Map();     // name -> { dependsOn, qualityCheck }

    this.contents = new Map();     // contentId -> content state

    this.sequence = 0;             // FIFO tie-breaker
    this.idCounter = 1;            // for auto contentId
  }

  /**
   * Register a production stage.
   * @param {string} name - Stage name (e.g., 'concept', 'script', 'production')
   * @param {Object} [options]
   * @param {string[]} [options.dependsOn] - Stages that must complete before this one
   * @param {Function} [options.qualityCheck] - (content) => { passed: boolean, reason?: string }
   * @returns {void}
   * @throws {Error} If stage name already exists
   */
  addStage(name, options = {}) {
    if (this.stageMap.has(name)) {
      throw new Error(`Stage '${name}' already exists`);
    }

    const { dependsOn = [], qualityCheck = null } = options;

    this.stages.push(name);

    this.stageMap.set(name, {
      dependsOn,
      qualityCheck
    });
  }

  /**
   * Submit content into the pipeline.
   * @param {Object} content - Must have { title, type }. May have metadata.
   * @param {Object} [options]
   * @param {number} [options.priority=0] - Higher = processed first
   * @returns {string} Auto-generated contentId
   * @throws {Error} If content is missing required fields (title, type)
   */
  submit(content, options = {}) {
    if (!content || !content.title || !content.type) {
      throw new Error("Content must have title and type");
    }

    const priority = options.priority ?? 0;
    const contentId = `content_${this.idCounter++}`;

    this.contents.set(contentId, {
      contentId,
      content,
      priority,
      sequence: this.sequence++,
      completedStages: [],
      failed: false,
      failReason: null
    });

    return contentId;
  }

  /**
   * Advance content to its next available stage.
   * Picks the first pending stage whose dependencies are all completed.
   * Runs the stage's qualityCheck if one exists.
   * @param {string} contentId
   * @returns {Object} { stage, status: 'stage_complete' | 'failed', reason? }
   * @throws {Error} If contentId doesn't exist
   * @throws {Error} If content is already completed or failed
   * @throws {Error} If no stages are available (unresolvable dependencies)
   */
  advance(contentId) {
    const item = this.contents.get(contentId);

    if (!item) {
      throw new Error("Invalid contentId");
    }

    if (item.failed) {
      throw new Error("Content has already failed");
    }

    if (item.completedStages.length === this.stages.length) {
      throw new Error("Content already completed");
    }

    for (let stageName of this.stages) {
      if (item.completedStages.includes(stageName)) {
        continue;
      }

      const { dependsOn, qualityCheck } = this.stageMap.get(stageName);

      const dependenciesMet = dependsOn.every(dep =>
        item.completedStages.includes(dep)
      );

      if (!dependenciesMet) {
        continue;
      }

      if (typeof qualityCheck === "function") {
        const result = qualityCheck(item.content);

        if (!result || result.passed !== true) {
          item.failed = true;
          item.failReason = result?.reason || "Quality check failed";

          return {
            stage: stageName,
            status: "failed",
            reason: item.failReason
          };
        }
      }

      item.completedStages.push(stageName);

      return {
        stage: stageName,
        status: "stage_complete"
      };
    }

    throw new Error("No resolvable stages available");
  }

  /**
   * Get the full status of a content item.
   * @param {string} contentId
   * @returns {Object} { contentId, currentStage, completedStages, pendingStages, status, failReason }
   *   status: 'queued' | 'in_progress' | 'completed' | 'failed'
   * @throws {Error} If contentId doesn't exist
   */
  getStatus(contentId) {
    const item = this.contents.get(contentId);

    if (!item) {
      throw new Error("Invalid contentId");
    }

    const completedStages = [...item.completedStages];

    const pendingStages = this.stages.filter(
      stage => !completedStages.includes(stage)
    );

    let status;

    if (item.failed) {
      status = "failed";
    } else if (completedStages.length === 0) {
      status = "queued";
    } else if (completedStages.length === this.stages.length) {
      status = "completed";
    } else {
      status = "in_progress";
    }

    return {
      contentId,
      currentStage:
        completedStages.length > 0
          ? completedStages[completedStages.length - 1]
          : null,
      completedStages,
      pendingStages,
      status,
      failReason: item.failed ? item.failReason : null
    };
  }

  /**
   * Get the processing queue ordered by priority (highest first), then FIFO.
   * Only includes content that still has stages to process (not completed/failed).
   * @returns {Array<{ contentId, title, priority, currentStage }>}
   */
  getQueue() {
    const activeItems = Array.from(this.contents.values()).filter(item => {
      if (item.failed) return false;
      if (item.completedStages.length === this.stages.length) return false;
      return true;
    });

    activeItems.sort((a, b) => {
      if (b.priority !== a.priority) {
        return b.priority - a.priority;
      }
      return a.sequence - b.sequence;
    });

    return activeItems.map(item => ({
      contentId: item.contentId,
      title: item.content.title,
      priority: item.priority,
      currentStage:
        item.completedStages.length > 0
          ? item.completedStages[item.completedStages.length - 1]
          : null
    }));
  }
}

module.exports = ContentPipeline;
