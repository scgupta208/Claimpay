const swaggerJSDoc = require('swagger-jsdoc');

const swaggerDefinition = {
  openapi: '3.0.0',
  info: {
    title: 'ClaimPay Backend API',
    version: '1.0.0',
    description: 'API & database documentation for ClaimPay Settlement Tracking & Eligibility Platform',
    contact: {
      name: 'ClaimPay Engineering Team',
      email: 'dev@claimpay.com'
    }
  },
  servers: [
    {
      url: '/api/v1',
      description: 'API Version 1'
    }
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT'
      }
    },
    schemas: {
      StandardResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: true },
          data: { type: 'object', nullable: true },
          message: { type: 'string', example: 'Operation completed successfully' },
          error: { type: 'string', nullable: true, example: null }
        }
      },
      User: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          email: { type: 'string', format: 'email' },
          first_name: { type: 'string' },
          last_name: { type: 'string' },
          phone_number: { type: 'string' },
          role: { type: 'string', enum: ['USER', 'ADMIN', 'SUPER_ADMIN'] },
          is_active: { type: 'boolean' },
          created_at: { type: 'string', format: 'date-time' }
        }
      },
      Claim: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          category_id: { type: 'string', format: 'uuid' },
          title: { type: 'string' },
          description: { type: 'string' },
          provider_name: { type: 'string' },
          deadline: { type: 'string', format: 'date-time', nullable: true },
          payout_amount: { type: 'string' },
          status: { type: 'string', enum: ['PUBLISHED', 'ARCHIVED', 'DRAFT'] },
          eligibility_required: { type: 'boolean' },
          external_url: { type: 'string', format: 'uri', description: 'Official claim form / direct filing link' },
          content: { type: 'object' },
          listing_type: { type: 'string', example: 'Class Action' },
          summary: { type: 'string' },
          qualify_points: { type: 'array', items: { type: 'string' } },
          company_website: { type: 'string', format: 'uri', description: 'Used to look up the company logo' },
          settlement_website: { type: 'string', format: 'uri' },
          administrator_name: { type: 'string' },
          case_filed_date: { type: 'string', format: 'date', nullable: true },
          case_number: { type: 'string' },
          filing_open: { type: 'boolean', readOnly: true, description: 'False once the deadline has passed' }
        }
      },
      UserClaim: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          user_id: { type: 'string', format: 'uuid' },
          claim_id: { type: 'string', format: 'uuid' },
          status: { type: 'string', enum: ['READY_TO_FILE', 'FILED', 'UNDER_REVIEW', 'PROCESSING', 'PAID'] },
          reference_number: { type: 'string', description: 'Official confirmation number' },
          submitted_at: { type: 'string', format: 'date-time', nullable: true, description: 'Date the user actually filed' },
          paid_amount: { type: 'number', nullable: true },
          paid_reported_at: { type: 'string', format: 'date-time', nullable: true },
          completed_at: { type: 'string', format: 'date-time', nullable: true },
          notes: { type: 'string' }
        }
      },
      EligibilityEvaluationRequest: {
        type: 'object',
        required: ['answers'],
        properties: {
          answers: {
            type: 'array',
            items: {
              type: 'object',
              required: ['questionId', 'value'],
              properties: {
                questionId: { type: 'string', format: 'uuid' },
                value: { type: 'string', example: 'yes' }
              }
            }
          }
        }
      },
      Address: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          address_line1: { type: 'string' },
          address_line2: { type: 'string' },
          city: { type: 'string' },
          state: { type: 'string' },
          postal_code: { type: 'string' },
          country: { type: 'string' },
          is_default: { type: 'boolean' }
        }
      }
    }
  }
};

const options = {
  swaggerDefinition,
  apis: ['./src/routes/*.js', './src/controllers/*.js']
};

module.exports = swaggerJSDoc(options);
