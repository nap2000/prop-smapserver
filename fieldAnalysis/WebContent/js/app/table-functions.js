/*
This file is part of SMAP.

SMAP is free software: you can redistribute it and/or modify
it under the terms of the GNU General Public License as published by
the Free Software Foundation, either version 3 of the License, or
(at your option) any later version.

SMAP is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
GNU General Public License for more details.

You should have received a copy of the GNU General Public License
along with SMAP.  If not, see <http://www.gnu.org/licenses/>.

*/

import "tablesorter";
import { addAnchors } from "commonReportFunctions";
import { formatConversation, htmlEncode } from "common";
import globals from "globals";
import localise from "localise";

var gTab = [],
	gIdx = -1;


/*
 * A conversation cell holds a one line summary, shown when text is not wrapped, and the latest messages, shown when it is
 * Sorting uses the time of the latest message.  Clicking it expands the record
 */
function conversationCell(raw, pkey, params, metaAttr) {
	var sortKey = "";
	try {
		var conv = JSON.parse(raw);
		if(conv && conv.length > 0 && conv[conv.length - 1].ts) {
			sortKey = conv[conv.length - 1].ts;
		}
	} catch (e) {
		// Not a conversation, shown as it is
	}
	return '<td ' + params + metaAttr + ' data-text="' + htmlEncode(sortKey) + '">'
		+ '<div class="conv-open" role="button" tabindex="0" data-pkey="' + htmlEncode(String(pkey)) + '" title="' + htmlEncode(localise.set["c_view"] || "View") + '">'
		+ '<span class="conv-when-nowrap">' + formatConversation(raw, false, 'summary') + '</span>'
		+ '<div class="conv-when-wrap">' + formatConversation(raw, false, 'compact') + '</div>'
		+ '</div></td>';
}

function generateTable(elementId, data, disp_desc, survey_ident, sId, hideRecord) {
	var i,j,k,
		fn = data.fn,
		groups = data.features,
		cols = data.cols,
		types = data.types,
		groupLabels = data.groups,
		isGrouped = false,
		isPeriod = false,
		numberCols,
		numberGroups,
		repeatCols = 1,
		title,
		val,
		key,
		type,
		params,
		record = [],
		curPeriod,
		curGroup,
		recordObject = {};
	
	if(typeof fn === "undefined") {
		fn = "none";
	}
	if(!cols || !groups) {
		return;
	}
	if(data.formName) {
		title = data.formName;
	} else {
		title = data.question;
	}
	
	// Write information about the table
	gTab = [];
	gTab[++gIdx] = '<div class="dt-panel"><div id="scroll_controls" class="dt-toolbar">';
	gTab[++gIdx] = '<div class="dt-info">';
	if(disp_desc) {
		gTab[++gIdx] = '<span class="dt-title">' + (htmlEncode(disp_desc) || '') + '</span>';
	} else if(fn != "none") {
		gTab[++gIdx] = '<span class="dt-title">' + (htmlEncode((localise.set[fn] || fn) + " " + (localise.set["c_of"] || "of") + ": " + (title || "")) || '') + '</span>';
	} else {
		gTab[++gIdx] = '<span class="dt-title">' + (htmlEncode(title) || '') + '</span>';
	}
	if(typeof data.totals !== "undefined") {
		gTab[++gIdx] = '<span class="dt-count">';
		gTab[++gIdx] = data.totals.filtered_count + ' / ' + data.totals.total_count;
		gTab[++gIdx] = '</span>';
		if(data.totals.bad_count > 0) {
			gTab[++gIdx] = '<span class="dt-bad-count">' + data.totals.bad_count + ' ' + localise.set["a_mb"] + '</span>';
		}
	}
	gTab[++gIdx] = '</div>';

	// Add next / previous buttons
	if(typeof data.totals !== "undefined" && data.totals.returned_count < data.totals.total_count) {
		gTab[++gIdx] = '<div class="dt-nav d-flex gap-1">';
		if(data.totals.start_key > 0) {
			gTab[++gIdx] = '<button class="btn btn-sm btn-outline-secondary dt-nav-btn get_less" value=""><i class="fa fa-angle-double-left"></i></button>';
		} else {
			gTab[++gIdx] = '<button class="btn btn-sm btn-outline-secondary dt-nav-btn get_less_dis" disabled><i class="fa fa-angle-double-left"></i></button>';
		}
		if(data.totals.more_recs > 0) {
			gTab[++gIdx] = '<button class="btn btn-sm btn-outline-secondary dt-nav-btn get_more" value="' + data.totals.max_rec + '"><i class="fa fa-angle-double-right"></i></button>';
		} else {
			gTab[++gIdx] = '<button class="btn btn-sm btn-outline-secondary dt-nav-btn get_more_dis" disabled><i class="fa fa-angle-double-right"></i></button>';
		}
		gTab[++gIdx] = '</div>';
	}
	gTab[++gIdx] = '</div>';	// scroll controls
	
	if(typeof data.group !== "undefined") {
		isGrouped = true;
	}
	if(typeof data.interval !== "undefined" && data.period !== "none") {
		isPeriod = true;
	}
	gTab[++gIdx] = '<div id="scroll_zone">';
	gTab[++gIdx] = '<table form="' + data.fId + '" class="tablesorter dt-table">';

	// Write headers
	gTab[++gIdx] = '<thead>';

	numberCols = cols.length;
	var instanceidIdx = cols.indexOf("instanceid");
	if (instanceidIdx === -1) { instanceidIdx = cols.indexOf("_instanceid"); }

	// Add grouping columns across the top of the table if there are both time series and groups
	if(isPeriod && isGrouped) {
		numberGroups = groupLabels.length;
		repeatCols = numberGroups;
		gTab[++gIdx] = '<tr>';
		gTab[++gIdx] = '<td></td>';
		for(i = 0; i < numberGroups; i++) {
			gTab[++gIdx] = '<th colspan="';
			gTab[++gIdx] = numberCols;
			gTab[++gIdx] = '">';
			gTab[++gIdx] = htmlEncode(groupLabels[i]);
			gTab[++gIdx] = '</th>';
		}
		gTab[++gIdx] = '</tr>';
	}
	
	// Add the column headings
	gTab[++gIdx] = '<tr>';
	if(isGrouped && !isPeriod) {
		gTab[++gIdx] = '<th>' + htmlEncode(data.group) + '</th>';
	} else if(isPeriod ){
		gTab[++gIdx] = '<th>' + htmlEncode(data.interval) + '</th>';
	} else {
		if(typeof globals !== "undefined" && globals.gCanEdit) {
			gTab[++gIdx] = '<th><span class="visually-hidden">' + htmlEncode(localise.set["c_action"]) + '</span></th>';			// Add empty header for edit button
		}
		if(!hideRecord) {
			gTab[++gIdx] = '<th>Record</th>';
		}
	}
	
	for(j = 0; j < repeatCols; j++) {
		for(i = 0; i < numberCols; i++) {	
			if(cols[i] !== "_instanceid" && cols[i] !== "instanceid" && cols[i] !== "_task_key" &&
					cols[i] !== "_task_replace"&& cols[i] !== "prikey" && cols[i] !== "_modified") {
				gTab[++gIdx] = (instanceidIdx >= 0 && i <= instanceidIdx) ? '<th data-meta="true">' : '<th>';
				var translatedName = cols[i];
				if(translatedName.indexOf('_') == 0) {
					if(translatedName === "_device") {
						translatedName = localise.set["c_device"];
					} else if(translatedName === "_bad") {
						translatedName = localise.set["a_mb"];
					} else if(translatedName === "_bad_reason") {
						translatedName = localise.set["c_reason"];
					} else {
						translatedName = localise.set[translatedName];
						if(!translatedName || translatedName.trim().length === 0) {
							translatedName = cols[i];
						}
					}
				}
				if(types[i] === "dateTime") {
					gTab[++gIdx] = htmlEncode(translatedName) + ' (' + localise.set["c_lt"] + ')';
				} else {
					gTab[++gIdx] = htmlEncode(translatedName);
				}
				gTab[++gIdx] = '</th>';
			}
		}
	}
	
	gTab[++gIdx] = '</tr></thead><tbody>';

	/*
	 * If the data is both grouped by a question and grouped by time then there a single
	 *  record of data will be spread across multiple feature objects
	 */
	if(isGrouped && isPeriod) {

		for(i = 0; i < groups.length; i++) {
			if(curPeriod != groups[i].properties.period) {				
				if(typeof curPeriod !== "undefined") {
					writeRecord(record, recordObject, groupLabels, numberCols);
				}
				curPeriod = groups[i].properties.period;
				record = [];
				recordObject = {};
				record.push(groups[i].properties.period);
			}
			
			curGroup = groups[i].properties.group_label;
			if(typeof recordObject[curGroup] === "undefined") {
				recordObject[curGroup] = [];
			}
			for(k = 0; k < cols.length; k++) {
				key = cols[k];
				val = addAnchors(htmlEncode(groups[i].properties[key]), true);  // Anchors after any HTML in the data has been encoded
				recordObject[curGroup].push(val);
			}
		}
		if(typeof curPeriod !== "undefined") {
			writeRecord(record, recordObject, groupLabels, numberCols);
		}
	} else {
	
		for(i = 0; i < groups.length; i++) {
			
			gTab[++gIdx] = '<tr>';

			if(isGrouped && !isPeriod) {
				gTab[++gIdx] = '<td>';
				gTab[++gIdx] = htmlEncode(groups[i].properties.group_label);
				gTab[++gIdx] = '</td>';
			} else if(isPeriod) {
				gTab[++gIdx] = '<td>';
				gTab[++gIdx] = groups[i].properties.period;
				gTab[++gIdx] = '</td>';
			} else {
if(globals.gCanEdit) {
					// Add a button to edit the survey data in web forms
					gTab[++gIdx] = '<td>';
					if(groups[i].properties.parkey == "0") {
						gTab[++gIdx] = '<div class="menu_button btn context_table" type="button" data-pkey="';
						gTab[++gIdx] = groups[i].properties.prikeys[0];
						gTab[++gIdx] = '" data-ident="';
						gTab[++gIdx] = survey_ident;
						gTab[++gIdx] = '" data-id="';
						gTab[++gIdx] = sId;
						gTab[++gIdx] = '" data-instanceid="';
						if(groups[i].properties.instanceid) {
							gTab[++gIdx] = groups[i].properties.instanceid;
						} else {
							gTab[++gIdx] = groups[i].properties._instanceid;		// Legacy instanceid name
						}
						gTab[++gIdx] = '"><span>&nbsp;</span><span>&nbsp;</span><span>&nbsp;</span></div>';
					}
					gTab[++gIdx] = '</td>';
				}
				if(!hideRecord) {
					gTab[++gIdx] = '<td>';
					gTab[++gIdx] = groups[i].properties.prikeys[0];
					gTab[++gIdx] = '</td>';
				}
			} 
			
	
			for(k = 0; k < cols.length; k++) {
				
				params = "";
				key = cols[k];
				type = types[k];
	
				if(key !== "_instanceid" && key !== "instanceid" && key !== "_task_key" &&
						key !== "_task_replace" && key !== "prikey" && key !== "_modified") {
					var metaAttr = (instanceidIdx >= 0 && k <= instanceidIdx) ? ' data-meta="true"' : '';
					if (isGrouped && fn === "none") {
						// Grouped but no aggregating function. Show as an array
						for(j = 0; j < groups[i].properties[key].length; j++) {
							val = htmlEncode(groups[i].properties[key][j]);

							if(typeof groups[i].geometry !== "undefined" &&         // Get the value from the geometry
								typeof groups[i].geometry.coordinates != "undefined") {
								val = groups[i].geometry.coordinates.join(',');
							}

							gTab[++gIdx] = '<td ' + params + metaAttr + '>';
							gTab[++gIdx] = addAnchors(val, true).join(',');
							gTab[++gIdx] = '</td>';
						}
					} else {
						val = htmlEncode(groups[i].properties[key]);
						if(key === "_bad") {
							if(val === "f") {
								params = 'class="good_r" pkey="' + groups[i].properties.prikeys[0] + '"';
								val = "No";
							} else {
								params = 'class="bad_r" pkey="' + groups[i].properties.prikeys[0] + '"';
								val = "Yes";
							}
						} else if(key === "_bad_reason") {
							if(val && val.indexOf("Replaced by") === 0) {	
								params = 'class="bad_replaced"';
							}
						} else if(key === "_complete") {
							val = (val === "f") ? "No" : "Yes";
						} else if(type === "dateTime") {
							//val = formatLocalTime(val);  all good
						}
						if(type === "conversation") {
							gTab[++gIdx] = conversationCell(groups[i].properties[key], groups[i].properties.prikeys[0], params, metaAttr);
						} else {
							gTab[++gIdx] = '<td ' + params + metaAttr + '>';
							gTab[++gIdx] = addAnchors(val, true).join(',');
							gTab[++gIdx] = '</td>';
						}
					}
				}
				
			}
		
			gTab[++gIdx] = '</tr>';
	
		}
	}

	gTab[++gIdx] = '</tbody></table></div></div></div>';
	document.getElementById(elementId).innerHTML=gTab.join('');
	gTab = [];	// Free memory


}

function generateUserTable(elementId, data, user_ident, uId, subject_type) {
	var i,j,k,
		groups = data.features,
		cols = data.cols,
		types = data.types,
		groupLabels = data.groups,
		isGrouped = false,
		isPeriod = false,
		numberCols,
		numberGroups,
		repeatCols = 1,
		title,
		val,
		key,
		type,
		params,
		record = [],
		curPeriod,
		curGroup,
		recordObject = {};

	if(data.formName) {
		title = data.formName;
	} else {
		title = data.question;
	}
	if(title === 'Usage') {
		title = localise.set["a_ua"];
	}

	// Write information about the table
	gTab = [];
	gTab[++gIdx] = '<div class="dt-panel"><div id="scroll_controls" class="dt-toolbar">';
	gTab[++gIdx] = '<div class="dt-info">';
	if(typeof disp_desc !== "undefined") {
		gTab[++gIdx] = '<span class="dt-title">' + htmlEncode(disp_desc) + '</span>';
	} else {
		gTab[++gIdx] = '<span class="dt-title">' + htmlEncode(title) + '</span>';
	}
	if(typeof data.totals !== "undefined") {
		gTab[++gIdx] = '<span class="dt-count">' + data.totals.filtered_count + ' / ' + data.totals.total_count + '</span>';
	}
	gTab[++gIdx] = '</div>';

	// Add next / previous buttons
	if(typeof data.totals !== "undefined" && data.totals.returned_count < data.totals.total_count) {
		gTab[++gIdx] = '<div class="dt-nav d-flex gap-1">';
		if(data.totals.start_key > 0) {
			gTab[++gIdx] = '<button class="btn btn-sm btn-outline-secondary dt-nav-btn get_less" value=""><i class="fa fa-angle-double-left"></i></button>';
		} else {
			gTab[++gIdx] = '<button class="btn btn-sm btn-outline-secondary dt-nav-btn get_less_dis" disabled><i class="fa fa-angle-double-left"></i></button>';
		}
		if(data.totals.more_recs > 0) {
			gTab[++gIdx] = '<button class="btn btn-sm btn-outline-secondary dt-nav-btn get_more" value="' + data.totals.max_rec + '"><i class="fa fa-angle-double-right"></i></button>';
		} else {
			gTab[++gIdx] = '<button class="btn btn-sm btn-outline-secondary dt-nav-btn get_more_dis" disabled><i class="fa fa-angle-double-right"></i></button>';
		}
		gTab[++gIdx] = '</div>';
	}
	gTab[++gIdx] = '</div>';	// scroll controls

	if(typeof data.group !== "undefined") {
		isGrouped = true;
	}
	if(typeof data.interval !== "undefined" && data.period !== "none") {
		isPeriod = true;
	}
	gTab[++gIdx] = '<div id="scroll_zone">';
	gTab[++gIdx] = '<table form="' + data.fId + '" class="tablesorter dt-table">';

	// Write headers
	gTab[++gIdx] = '<thead>';

	numberCols = cols.length;

	// Add the column headings

	if(typeof globals !== "undefined" && globals.gCanEdit && subject_type !== 'user_locations') {
		gTab[++gIdx] = '<th><span class="visually-hidden">' + htmlEncode(localise.set["c_action"]) + '</span></th>';			// Add empty header for edit button
	}
	gTab[++gIdx] = '<th>Record</th>';

	for(j = 0; j < repeatCols; j++) {
		for(i = 0; i < numberCols; i++) {
			if(cols[i] !== "_instanceid" && cols[i] !== "instanceid" && cols[i] !== "_task_key" &&
				cols[i] !== "_task_replace"&& cols[i] !== "prikey" && cols[i] !== "_modified") {
				gTab[++gIdx] = '<th>';
				if(types[i] === "dateTime") {
					gTab[++gIdx] = cols[i] + ' (' + localise.set["c_lt"] + ')';
				} else {
					gTab[++gIdx] = cols[i];
				}
				gTab[++gIdx] = '</th>';
			}
		}
	}

	gTab[++gIdx] = '</tr></thead><tbody>';

	/*
	 * If the data is both grouped by a question and grouped by time then there a single
	 *  record of data will be spread across multiple feature objects
	 */

	for(i = 0; i < groups.length; i++) {

		gTab[++gIdx] = '<tr>';

if(globals.gCanEdit && subject_type !== 'user_locations') {
			// Add a button to edit the survey data in web forms
			gTab[++gIdx] = '<td>';
				gTab[++gIdx] = '<div class="menu_button btn context_table" type="button"';
				gTab[++gIdx] = ' data-ident="';
				gTab[++gIdx] = groups[i].properties.survey_ident;
				gTab[++gIdx] = '" data-id="';
				gTab[++gIdx] = groups[i].properties.s_id;
				gTab[++gIdx] = '" data-instanceid="';
				if(groups[i].properties.instanceid) {
					gTab[++gIdx] = groups[i].properties.instanceid;
				} else {
					gTab[++gIdx] = groups[i].properties._instanceid;		// Legacy instanceid name
				}
				gTab[++gIdx] = '"><span>&nbsp;</span><span>&nbsp;</span><span>&nbsp;</span></div>';
			gTab[++gIdx] = '</td>';
		}
		gTab[++gIdx] = '<td>';
		gTab[++gIdx] = groups[i].properties.prikey;
		gTab[++gIdx] = '</td>';


		for(k = 0; k < cols.length; k++) {

			params = "";
			key = cols[k];
			type = types[k];

			if(key !== "_instanceid" && key !== "instanceid" && key !== "_task_key" &&
				key !== "_task_replace" && key !== "prikey" && key !== "_modified") {
				val = htmlEncode(groups[i].properties[key]);
				if(type === "geometry" && typeof groups[i].geometry !== "undefined") {
					// Get the value from the geometry
					val = groups[i].geometry.type + '[' + groups[i].geometry.coordinates + ']';
				} else if(key === "_bad") {
					if(val === "f") {
						params = 'class="good_r" pkey="' + groups[i].properties.prikeys[0] + '"';
						val = "No";
					} else {
						params = 'class="bad_r" pkey="' + groups[i].properties.prikeys[0] + '"';
						val = "Yes";
					}
				} else if(key === "_bad_reason") {
					if(val && val.indexOf("Replaced by") === 0) {
						params = 'class="bad_replaced"';
					}
				} else if(key === "_complete") {
					val = (val === "f") ? "No" : "Yes";
				} else if(type === "dateTime") {
					//val = formatLocalTime(val);  all good
				}
				gTab[++gIdx] = '<td ' + params + '>';
				gTab[++gIdx] = addAnchors(val, true).join(',');

				gTab[++gIdx] = '</td>';
			}

		}

		gTab[++gIdx] = '</tr>';

	}


	gTab[++gIdx] = '</tbody></table></div></div></div>';
	document.getElementById(elementId).innerHTML=gTab.join('');
	gTab = [];	// Free memory


}

function writeRecord(record, recordObject, groupLabels, numberCols) {
	var i, j,
		subRecord = [];

	gTab[++gIdx] = '<tr>';
	for(i = 0; i < groupLabels.length; i++) {
		subRecord = recordObject[groupLabels[i]];
		if(typeof subRecord === "undefined") {
			for(j = 0; j < numberCols; j++) {
				record.push("");
			}
		} else {
			record = record.concat(subRecord);
		}
	}
	for(i = 0; i < record.length; i++) {
		gTab[++gIdx] = '<td>';
		gTab[++gIdx] = record[i];
		gTab[++gIdx] = '</td>';
	}
	gTab[++gIdx] = '</tr>';
}

export { generateTable, generateUserTable };
