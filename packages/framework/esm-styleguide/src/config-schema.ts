import { type ConfigSchema, Type, validators } from '@egen-civitas/esm-config';
import { type TagColor, tagColors } from './utils.js';

export interface StyleguideConfigObject {
  'Brand color #1': string;
  'Brand color #2': string;
  'Brand color #3': string;
  /**
   * The name of this deployment/implementation, shown in the UI.
   */
  implementationName: string;
  preferredCalendar: {
    [key: string]: string;
  };
  preferredDateLocale: {
    [key: string]: string;
  };
  /**
   * Colors for primary/secondary classification tags.
   */
  classificationTags: {
    primaryColor: TagColor;
    secondaryColor: TagColor;
  };
}

const classificationTagConfigSchema: ConfigSchema = {
  primaryColor: {
    _type: Type.String,
    _description: 'The color for displaying primary classification tags',
    _default: 'red',
    _validators: [validators.oneOf(tagColors)],
  },
  secondaryColor: {
    _type: Type.String,
    _description: 'The color for displaying secondary classification tags',
    _default: 'blue',
    _validators: [validators.oneOf(tagColors)],
  },
};

export const esmStyleGuideSchema: ConfigSchema = {
  'Brand color #1': {
    _default: '',
    _description: 'Couleur CSS optionnelle ; vide = couleur du thème (--primary).',
    _type: Type.String,
  },
  'Brand color #2': {
    _default: '',
    _description: 'Couleur CSS optionnelle ; vide = couleur du thème (--primary).',
    _type: Type.String,
  },
  'Brand color #3': {
    _default: '',
    _description: 'Couleur CSS optionnelle ; vide = couleur du thème (--primary).',
    _type: Type.String,
  },
  implementationName: {
    _type: Type.String,
    _description: 'The name of the deployment or authority displayed in the UI.',
    _default: 'Framework',
  },
  preferredCalendar: {
    _type: Type.Object,
    _description:
      "Keys should be locale codes, values should be the preferred calendar for that locale. For example, {'am': 'ethiopic'}.",
    _default: {
      am: 'ethiopic',
    },
    _elements: {
      _validators: [
        validators.oneOf([
          'buddhist',
          'chinese',
          'coptic',
          'dangi',
          'ethioaa',
          'ethiopic',
          'gregory',
          'hebrew',
          'indian',
          'islamic',
          'islamic-umalqura',
          'islamic-tbla',
          'islamic-civil',
          'islamic-rgsa',
          'iso8601',
          'japanese',
          'persian',
          'roc',
          'islamicc',
        ]),
      ],
    },
  },
  preferredDateLocale: {
    _type: Type.Object,
    _description:
      "Allows setting the locale used for date formatting for any browser locale. Keys should be locale codes, values should be the preferred locale for formatting dates. For example, {'en': 'en-US', 'fr-CA': 'en-CA'}.",
    _default: {
      en: 'en-GB',
    },
    _elements: {
      _type: Type.String,
    },
  },
  classificationTags: classificationTagConfigSchema,
};
